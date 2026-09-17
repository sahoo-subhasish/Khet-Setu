# ==============================================================================
# Demo Scenarios — realistic Delhi-NCR agricultural supply chain
# Used for standalone testing when no scenario is passed via stdin/API
# ==============================================================================

# PICKUP: Vehicle starts empty at Mandi Hub, collects produce from farmers
DEFAULT_PICKUP_SCENARIO = {
    "num_vehicles": 3,
    "vehicle_ids": ["VEH_001", "VEH_002", "VEH_003"],
    "vehicle_capacities": [50, 40, 35],
    "depot": 0,
    "locations": [
        {
            "id": "HUB_AZADPUR",
            "name": "Azadpur Mandi (Hub)",
            "type": "hub",
            "lat": 28.7172,
            "lon": 77.1780,
            "demand": 0,
        },
        {
            "id": "FARMER_001",
            "name": "Ramesh - Sonipat Wheat Farm",
            "type": "farmer",
            "lat": 28.9286,
            "lon": 77.0910,
            "demand": 18,
        },
        {
            "id": "FARMER_002",
            "name": "Suresh - Narela Vegetable Farm",
            "type": "farmer",
            "lat": 28.8529,
            "lon": 77.0930,
            "demand": 12,
        },
        {
            "id": "FARMER_003",
            "name": "Laxmi - Najafgarh Potato Farm",
            "type": "farmer",
            "lat": 28.6093,
            "lon": 76.9798,
            "demand": 22,
        },
        {
            "id": "FARMER_004",
            "name": "Dinesh - Ghaziabad Tomato Farm",
            "type": "farmer",
            "lat": 28.6692,
            "lon": 77.4538,
            "demand": 15,
        },
        {
            "id": "FARMER_005",
            "name": "Kamla - Bahadurgarh Onion Farm",
            "type": "farmer",
            "lat": 28.6862,
            "lon": 76.9355,
            "demand": 10,
        },
        {
            "id": "FARMER_006",
            "name": "Bhola - Faridabad Cauliflower Farm",
            "type": "farmer",
            "lat": 28.4089,
            "lon": 77.3178,
            "demand": 20,
        },
    ],
}

# DELIVERY: Vehicle starts full at Mandi Hub, delivers produce to buyers
DEFAULT_DELIVERY_SCENARIO = {
    "num_vehicles": 3,
    "vehicle_ids": ["VEH_001", "VEH_002", "VEH_003"],
    "vehicle_capacities": [50, 40, 35],
    "depot": 0,
    "locations": [
        {
            "id": "HUB_AZADPUR",
            "name": "Azadpur Mandi (Hub)",
            "type": "hub",
            "lat": 28.7172,
            "lon": 77.1780,
            "demand": 0,
        },
        {
            "id": "BUYER_001",
            "name": "FreshMart Supermarket - Connaught Place",
            "type": "buyer",
            "lat": 28.6315,
            "lon": 77.2167,
            "demand": 14,
        },
        {
            "id": "BUYER_002",
            "name": "Hotel Oberoi Kitchen - Lodhi Road",
            "type": "buyer",
            "lat": 28.5933,
            "lon": 77.2290,
            "demand": 8,
        },
        {
            "id": "BUYER_003",
            "name": "Mothers Dairy Booth - Dwarka",
            "type": "buyer",
            "lat": 28.5921,
            "lon": 77.0460,
            "demand": 20,
        },
        {
            "id": "BUYER_004",
            "name": "Sabzi Mandi Retailer - Lajpat Nagar",
            "type": "buyer",
            "lat": 28.5700,
            "lon": 77.2373,
            "demand": 16,
        },
        {
            "id": "BUYER_005",
            "name": "Big Basket Warehouse - Noida Sec 62",
            "type": "buyer",
            "lat": 28.6270,
            "lon": 77.3650,
            "demand": 25,
        },
        {
            "id": "BUYER_006",
            "name": "ITC Maurya Restaurant - Chanakyapuri",
            "type": "buyer",
            "lat": 28.5975,
            "lon": 77.1730,
            "demand": 10,
        },
    ],
}


def get_default_scenario(mode="pickup"):
    """Returns the appropriate demo scenario based on mode."""
    return DEFAULT_PICKUP_SCENARIO if mode == "pickup" else DEFAULT_DELIVERY_SCENARIO
