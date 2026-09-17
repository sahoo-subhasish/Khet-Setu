import json
import os
import sys
import requests
from ortools.constraint_solver import pywrapcp
from ortools.constraint_solver import routing_enums_pb2

OSRM_TABLE_URL = "http://router.project-osrm.org/table/v1/driving"
OSRM_ROUTE_URL = "http://router.project-osrm.org/route/v1/driving"
from demo_scenarios import get_default_scenario


def parse_input_scenario(raw_data, mode="pickup"):
    """
    Parses both pickup & delivery scenario objects (with hub, orders, vehicle)
    and raw location arrays into the standard optimizer data format.
    """
    if not isinstance(raw_data, dict):
        raw_data = get_default_scenario(mode)

    vehicle_ids = list(raw_data.get("vehicle_ids", []))
    vehicle_capacities = list(raw_data.get("vehicle_capacities", []))

    if "vehicles" in raw_data and isinstance(raw_data["vehicles"], list):
        if not vehicle_ids:
            vehicle_ids = [
                v.get("id") or v.get("vehicleId") or v.get("vehicleNumber") or f"VEH_{i+1:03d}"
                for i, v in enumerate(raw_data["vehicles"])
            ]
        if not vehicle_capacities:
            vehicle_capacities = [
                int(v.get("payloadCapacityKg", v.get("capacity", 1000)))
                for v in raw_data["vehicles"]
            ]

    num_vehicles = int(raw_data.get("num_vehicles", len(vehicle_ids) if vehicle_ids else 1))
    if not vehicle_capacities:
        vehicle_capacities = [1000] * num_vehicles

    while len(vehicle_ids) < num_vehicles:
        vehicle_ids.append(f"VEH_{len(vehicle_ids)+1:03d}")

    if "locations" in raw_data and isinstance(raw_data["locations"], list):
        locations = raw_data["locations"]
        if mode == "delivery":

            locations = [
                {**loc, "demand": -abs(loc.get("demand", 0))} if loc.get("type") != "hub" else loc
                for loc in locations
            ]
        return {
            "locations": locations,
            "num_vehicles": num_vehicles,
            "vehicle_capacities": vehicle_capacities,
            "vehicle_ids": vehicle_ids,
            "depot": int(raw_data.get("depot", 0)),
        }

    # Scenario format: { hub: { coordinates: [lng, lat] }, orders: [...], vehicle: { payloadCapacityKg } }
    if "hub" in raw_data:
        hub = raw_data["hub"]
        hub_coords = hub.get("coordinates", [hub.get("lon", 77.209), hub.get("lat", 28.6139)])
        hub_lon = hub_coords[0] if isinstance(hub_coords, (list, tuple)) else hub.get("lon", 77.209)
        hub_lat = hub_coords[1] if isinstance(hub_coords, (list, tuple)) else hub.get("lat", 28.6139)

        locations = [
            {
                "id": hub.get("id", "HUB_001"),
                "name": hub.get("name", "Mandi Hub"),
                "type": "hub",
                "lat": float(hub_lat),
                "lon": float(hub_lon),
                "demand": 0,
            }
        ]

        for idx, order in enumerate(raw_data.get("orders", [])):
            target = order.get("pickup" if mode == "pickup" else "delivery", {})
            coords = target.get("coordinates", [target.get("lon", 0), target.get("lat", 0)])
            lon = coords[0] if isinstance(coords, (list, tuple)) else target.get("lon", 0)
            lat = coords[1] if isinstance(coords, (list, tuple)) else target.get("lat", 0)
            qty = int(order.get("quantityKg", order.get("demand", 0)))
            if mode == "delivery":
                qty = -qty

            locations.append(
                {
                    "id": target.get("id", f"STOP_{idx + 1}"),
                    "name": target.get("name", f"Farmer {idx + 1}" if mode == "pickup" else f"Buyer {idx + 1}"),
                    "type": "farmer" if mode == "pickup" else "buyer",
                    "lat": float(lat),
                    "lon": float(lon),
                    "demand": qty,
                }
            )

        single_v = raw_data.get("vehicle", {})
        single_vid = (
            single_v.get("id")
            or single_v.get("vehicleId")
            or single_v.get("vehicleNumber")
            or "VEH_001"
        )
        vehicle_capacity = int(single_v.get("payloadCapacityKg", 1500))
        return {
            "locations": locations,
            "num_vehicles": 1,
            "vehicle_capacities": [vehicle_capacity],
            "vehicle_ids": [single_vid],
            "depot": 0,
        }

    return load_scenario_data(get_default_scenario(mode), mode=mode)


def create_distance_matrix(locations):
    """
    Extracts coordinates and queries OSRM (Open Source Routing Machine)
    to create an N x N real road distance matrix in meters.
    """
    coords = [(loc["lon"], loc["lat"]) for loc in locations]
    coord_str = ";".join(f"{lon},{lat}" for lon, lat in coords)
    url = f"{OSRM_TABLE_URL}/{coord_str}?annotations=distance"

    resp = requests.get(url, timeout=12)
    data = resp.json()

    if data.get("code") != "Ok" or "distances" not in data:
        raise RuntimeError(f"OSRM distance matrix error: {data.get('message', data.get('code'))}")

    return [[int(round(d)) for d in row] for row in data["distances"]]


def get_route_geometry(ordered_stops):
    """
    Queries OSRM Route service for the exact turn-by-turn road polyline
    geometry (GeoJSON LineString) along the ordered stop sequence.
    """
    if len(ordered_stops) < 2:
        return {"type": "LineString", "coordinates": []}

    coords = [(s["lon"], s["lat"]) for s in ordered_stops]
    coord_str = ";".join(f"{lon},{lat}" for lon, lat in coords)
    url = f"{OSRM_ROUTE_URL}/{coord_str}?overview=full&geometries=geojson"

    try:
        resp = requests.get(url, timeout=12)
        data = resp.json()
        if data.get("code") == "Ok" and "routes" in data and len(data["routes"]) > 0:
            route_info = data["routes"][0]
            return {
                "geometry": route_info.get("geometry", {"type": "LineString", "coordinates": []}),
                "durationSeconds": int(round(route_info.get("duration", 0))),
            }
    except Exception:
        pass

    # Fallback to straight segments if OSRM route service is temporarily unavailable
    return {
        "geometry": {
            "type": "LineString",
            "coordinates": [[s["lon"], s["lat"]] for s in ordered_stops],
        },
        "durationSeconds": 0,
    }


def create_data_model(scenario=None, mode="pickup"):
    """Stores the data for the problem."""
    data = parse_input_scenario(scenario or get_default_scenario(mode), mode=mode)
    data["distance_matrix"] = create_distance_matrix(data["locations"])
    data["demands"] = [loc.get("demand", 0) for loc in data["locations"]]
    return data


def solve_pickup_routing(scenario=None, mode="pickup", as_json=False):
    """
    Solves the routing problem using real OSRM road distances and Google OR-Tools.
    Returns a comprehensive structured result dictionary with stop sequences and GeoJSON polylines.
    """
    data = create_data_model(scenario, mode=mode)

    manager = pywrapcp.RoutingIndexManager(
        len(data["distance_matrix"]),
        data["num_vehicles"],
        data["depot"]
    )
    routing = pywrapcp.RoutingModel(manager)

    def distance_callback(from_index, to_index):
        from_node = manager.IndexToNode(from_index)
        to_node = manager.IndexToNode(to_index)
        return data["distance_matrix"][from_node][to_node]

    transit_callback_index = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_callback_index)

    # dimension: distance (150 km max travel limit per vehicle)
    dimension_name = "Distance"
    routing.AddDimension(
        transit_callback_index,
        0,
        150000,
        True,
        dimension_name,
    )
    distance_dimension = routing.GetDimensionOrDie(dimension_name)
    distance_dimension.SetGlobalSpanCostCoefficient(100)

    # dimension: vehicle capacity
    def demand_callback(from_index):
        from_node = manager.IndexToNode(from_index)
        return data["demands"][from_node]

    demand_callback_index = routing.RegisterUnaryTransitCallback(demand_callback)

    if mode == "pickup":
        # pickup: vehicle starts empty (0), picks up produce, load increases
        routing.AddDimensionWithVehicleCapacity(
            demand_callback_index,
            0,
            data["vehicle_capacities"],
            True, 
            "Capacity",
        )
    else:
        # delivery: vehicle starts full, drops off produce (negative demands), load decreases
        routing.AddDimensionWithVehicleCapacity(
            demand_callback_index,
            0,
            data["vehicle_capacities"],
            False, 
            "Capacity",
        )
        capacity_dimension = routing.GetDimensionOrDie("Capacity")
        for vehicle_id in range(data["num_vehicles"]):
            capacity_dimension.CumulVar(
                routing.Start(vehicle_id)
            ).SetValue(
                data["vehicle_capacities"][vehicle_id]
            )

    search_parameters = pywrapcp.DefaultRoutingSearchParameters()
    search_parameters.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    )
    search_parameters.time_limit.seconds = 30

    solution = routing.SolveWithParameters(search_parameters)

    if not solution:
        result = {
            "status": "failed",
            "message": "No feasible route found satisfying vehicle capacity or distance limits.",
            "summary": {
                "totalRoutes": 0,
                "totalDistanceMeters": 0,
                "totalDistanceKm": 0,
                "totalStops": 0,
                "peakLoadKg": 0,
                "vehicleCapacityKg": data["vehicle_capacities"][0] if data["vehicle_capacities"] else 0,
            },
            "routes": [],
            "stops": [],
        }
        if as_json:
            print(json.dumps(result, indent=2))
        else:
            print(f"\nMode: {mode.upper()} | Status: FAILED")
            print(result["message"])
        return result

    # build structured output
    routes_list = []
    total_system_distance = 0
    total_system_load = 0
    all_stops_flat = []

    for vehicle_idx in range(data["num_vehicles"]):
        if not routing.IsVehicleUsed(solution, vehicle_idx):
            continue

        vehicle_id = (
            data["vehicle_ids"][vehicle_idx]
            if "vehicle_ids" in data and vehicle_idx < len(data["vehicle_ids"])
            else f"VEH_{vehicle_idx + 1:03d}"
        )

        index = routing.Start(vehicle_idx)
        route_stops = []
        route_distance = 0
        step_number = 0

        # Pre-calculate total demand assigned to this route
        curr_idx = routing.Start(vehicle_idx)
        total_demand_served = 0
        while not routing.IsEnd(curr_idx):
            curr_node = manager.IndexToNode(curr_idx)
            total_demand_served += abs(data["demands"][curr_node])
            curr_idx = solution.Value(routing.NextVar(curr_idx))

        vehicle_capacity = data["vehicle_capacities"][vehicle_idx]
        # Pickup starts empty (0 kg); Delivery starts with exact cargo assigned (total_demand_served kg)
        vehicle_load = 0 if mode == "pickup" else total_demand_served

        while not routing.IsEnd(index):
            node_index = manager.IndexToNode(index)
            loc_info = data["locations"][node_index]
            stop_demand = abs(data["demands"][node_index])

            # Apply demand change (except at start depot where demand is 0)
            if step_number > 0:
                if mode == "pickup":
                    vehicle_load += stop_demand
                else:
                    vehicle_load -= stop_demand

            previous_index = index
            index = solution.Value(routing.NextVar(index))
            leg_distance = routing.GetArcCostForVehicle(previous_index, index, vehicle_idx)
            route_distance += leg_distance

            stop_data = {
                "step": step_number,
                "nodeIndex": node_index,
                "id": loc_info.get("id", f"LOC_{node_index}"),
                "name": loc_info.get("name", f"Node {node_index}"),
                "type": loc_info.get("type", "farmer" if mode == "pickup" else "buyer"),
                "lat": loc_info["lat"],
                "lon": loc_info["lon"],
                "coordinates": [loc_info["lon"], loc_info["lat"]],
                "demand": stop_demand,
                "vehicleLoadKg": vehicle_load,
                "legDistanceMeters": leg_distance,
                "legDistanceKm": round(leg_distance / 1000, 2),
            }
            route_stops.append(stop_data)
            all_stops_flat.append(stop_data)
            step_number += 1

        # Add closing depot node
        end_node_index = manager.IndexToNode(index)
        end_loc = data["locations"][end_node_index]
        closing_stop = {
            "step": step_number,
            "nodeIndex": end_node_index,
            "id": end_loc.get("id", "HUB_RETURN"),
            "name": f"{end_loc.get('name', 'Mandi Hub')} (Return)",
            "type": "hub",
            "lat": end_loc["lat"],
            "lon": end_loc["lon"],
            "coordinates": [end_loc["lon"], end_loc["lat"]],
            "demand": 0,
            "vehicleLoadKg": vehicle_load,
            "legDistanceMeters": 0,
            "legDistanceKm": 0,
        }
        route_stops.append(closing_stop)

        # Retrieve OSRM turn-by-turn road polyline geometry for Leaflet/Mapbox
        route_geo_info = get_route_geometry(route_stops)
        map_geometry = route_geo_info.get("geometry", {"type": "LineString", "coordinates": []})
        duration_seconds = route_geo_info.get("durationSeconds", 0)

        utilization = round((total_demand_served / vehicle_capacity) * 100, 2) if vehicle_capacity > 0 else 0

        route_entry = {
            "vehicleId": vehicle_id,
            "vehicleIndex": vehicle_idx,
            "summary": {
                "totalDistanceMeters": route_distance,
                "totalDistanceKm": round(route_distance / 1000, 2),
                "totalDurationSeconds": duration_seconds,
                "totalDurationMinutes": round(duration_seconds / 60, 1),
                "peakLoadKg": total_demand_served,
                "vehicleCapacityKg": vehicle_capacity,
                "capacityUtilizationPercent": utilization,
                "totalStops": len(route_stops),
            },
            "stops": route_stops,
            "mapGeometry": map_geometry,
        }
        routes_list.append(route_entry)
        total_system_distance += route_distance
        total_system_load += total_demand_served

    # Global System Summary
    primary_route = routes_list[0] if routes_list else None
    primary_capacity = primary_route["summary"]["vehicleCapacityKg"] if primary_route else 0
    primary_peak_load = primary_route["summary"]["peakLoadKg"] if primary_route else 0

    structured_result = {
        "status": "success",
        "mode": mode,
        "summary": {
            "totalRoutes": len(routes_list),
            "totalDistanceMeters": total_system_distance,
            "totalDistanceKm": round(total_system_distance / 1000, 2),
            "totalLoadKg": total_system_load,
            "loadLabel": "collected" if mode == "pickup" else "delivered",
            "totalStops": len(all_stops_flat),
            "peakLoadKg": primary_peak_load,
            "vehicleCapacityKg": primary_capacity,
            "vehiclesUsed": len(routes_list),
            "totalVehiclesAvailable": data["num_vehicles"],
            "assignedVehicleIds": [r["vehicleId"] for r in routes_list],
        },
        "routes": routes_list,
        # Direct top-level access for single-route Leaflet maps and Node test scripts
        "stops": primary_route["stops"] if primary_route else [],
        "mapGeometry": primary_route["mapGeometry"] if primary_route else {"type": "LineString", "coordinates": []},
    }

    if as_json:
        print(json.dumps(structured_result, indent=2))
    else:
        # Human-readable terminal output
        load_verb = "Collected" if mode == "pickup" else "Delivered"
        print(f"\nMode: {mode.upper()} | Optimization Objective: {solution.ObjectiveValue()}m")
        print(f"Total Routes: {len(routes_list)} | Total Load {load_verb}: {total_system_load} Kg")
        for r in routes_list:
            s = r["summary"]
            print(f"\n--- Route for Vehicle {r['vehicleId']} ---")
            if mode == "delivery":
                print(f"Distance: {s['totalDistanceKm']} km ({s['totalDistanceMeters']}m) | To Deliver: {s['peakLoadKg']} kg")
                for st in r["stops"]:
                    if st["type"] == "hub":
                        if "Return" in st["name"]:
                            print(f"  [{st['step']}] HUB: {st['name']} (Route Finished)")
                        else:
                            print(f"  [{st['step']}] HUB: {st['name']} (Departing with: {s['peakLoadKg']} kg)")
                    else:
                        print(f"  [{st['step']}] BUYER: {st['name']} (Delivered: {st['demand']} kg, Leg: {st['legDistanceKm']} km)")
            else:
                print(f"Distance: {s['totalDistanceKm']} km ({s['totalDistanceMeters']}m) | To Collect: {s['peakLoadKg']} kg")
                for st in r["stops"]:
                    if st["type"] == "hub":
                        if "Return" in st["name"]:
                            print(f"  [{st['step']}] HUB: {st['name']} (Unloaded: {s['peakLoadKg']} kg)")
                        else:
                            print(f"  [{st['step']}] HUB: {st['name']} (Departure)")
                    else:
                        print(f"  [{st['step']}] FARMER: {st['name']} (Collected: {st['demand']} kg, Leg: {st['legDistanceKm']} km)")
            geo_points = len(r['mapGeometry'].get('coordinates', []))
            print(f"  [GeoJSON] Road Polyline Coordinates: {geo_points} high-res road nodes generated for Leaflet")

        print(f"\nTotal distance across all vehicles: {round(total_system_distance / 1000, 2)} km")

    return structured_result


if __name__ == "__main__":
    as_json_flag = "--json" in sys.argv
    mode_arg = "pickup"
    for i, arg in enumerate(sys.argv):
        if arg == "--mode" and i + 1 < len(sys.argv):
            mode_arg = sys.argv[i + 1]

    # Check for scenario passed via --input or --stdin
    scenario_input = None
    for i, arg in enumerate(sys.argv):
        if arg == "--input" and i + 1 < len(sys.argv):
            with open(sys.argv[i + 1], "r", encoding="utf-8") as f:
                scenario_input = json.load(f)

    if "--stdin" in sys.argv:
        try:
            stdin_content = sys.stdin.read().strip()
            if stdin_content:
                scenario_input = json.loads(stdin_content)
        except Exception:
            pass

    solve_pickup_routing(scenario=scenario_input, mode=mode_arg, as_json=as_json_flag)