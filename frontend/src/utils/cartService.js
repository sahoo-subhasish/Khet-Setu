import { apiFetch } from './apiClient';
import { resolveSellerName, resolveOriginHub } from './sellerHubResolver';

const LOCAL_CART_KEY = 'khetsetu_guest_cart';

// Helper to get local cart
export function getLocalCart() {
  try {
    const raw = localStorage.getItem(LOCAL_CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn('Local cart read error:', e);
    return [];
  }
}

// Helper to save local cart
export function setLocalCart(items) {
  try {
    localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(items));
  } catch (e) {
    console.warn('Local cart write error:', e);
  }
}

// Clear local cart
export function clearLocalCart() {
  try {
    localStorage.removeItem(LOCAL_CART_KEY);
    localStorage.removeItem('khetsetu_dealer_cart');
  } catch (e) {
    console.warn('Local cart clear error:', e);
  }
}

// Fetch Cart from Backend (with local fallback if unauthenticated)
export async function fetchUserCart() {
  try {
    const token = localStorage.getItem('khetsetu_auth_token');
    if (!token) {
      const items = getLocalCart();
      return {
        success: true,
        cart: {
          items,
          totalFarmersSubtotal: items.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0),
          grandTotal: items.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0)
        }
      };
    }

    const res = await apiFetch('/api/cart');
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.cart) {
        return data;
      }
    }
  } catch (err) {
    console.warn('Backend cart fetch failed, using local cart:', err.message);
  }

  // Fallback
  const items = getLocalCart();
  return {
    success: true,
    cart: {
      items,
      totalFarmersSubtotal: items.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0),
      grandTotal: items.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0)
    }
  };
}

// Add Item to Cart
export async function addToCartService(cropListingItem, quantity = 1, unit = 'quintal') {
  const token = localStorage.getItem('khetsetu_auth_token');

  const cropId = cropListingItem.sellerListingId || cropListingItem._id || cropListingItem.id;
  const price = cropListingItem.pricePerUnit || cropListingItem.price || 0;
  const coverImage = cropListingItem.sellerPhoto || cropListingItem.coverImage || cropListingItem.image || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
  const cropName = cropListingItem.cropName || cropListingItem.name || 'Fresh Produce';
  const variety = cropListingItem.variety || '';
  const sellerId = cropListingItem.sellerId || 'seller-guest';
  const sellerRole = cropListingItem.sellerRole || 'farmer';
  const sellerName = resolveSellerName(cropListingItem.sellerName, cropName, sellerRole);
  const originHub = resolveOriginHub(cropListingItem.originHub, cropName);
  const packingType = cropListingItem.packingType || 'Gunny Bag';

  if (token) {
    try {
      const res = await apiFetch('/api/cart/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropListingId: cropId,
          quantity,
          unit: unit || cropListingItem.unit || 'quintal',
          cropName,
          variety,
          coverImage,
          pricePerUnit: price,
          sellerId,
          sellerName,
          sellerRole,
          originHub,
          packingType
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) return data;
      }
    } catch (err) {
      console.warn('API Add to Cart error:', err.message);
    }
  }

  // Local storage fallback for guests or offline mode
  const maxAvailable = cropListingItem.availableQuantity || cropListingItem.totalQuantity || cropListingItem.availableQuantitySnapshot || 500;
  const localItems = getLocalCart();
  const existingIdx = localItems.findIndex((i) => i.cropListingId === cropId);

  let isCapped = false;
  let finalQty = quantity;

  if (existingIdx > -1) {
    if (localItems[existingIdx].quantity + quantity > maxAvailable) {
      finalQty = Math.max(1, maxAvailable);
      isCapped = true;
    } else {
      finalQty = localItems[existingIdx].quantity + quantity;
    }
    localItems[existingIdx].quantity = finalQty;
    localItems[existingIdx].availableQuantity = maxAvailable;
  } else {
    if (quantity > maxAvailable) {
      finalQty = Math.max(1, maxAvailable);
      isCapped = true;
    }
    localItems.push({
      cropListingId: cropId,
      sellerId: cropListingItem.sellerId || 'seller-guest',
      sellerName,
      sellerRole,
      originHub,
      cropName,
      variety: cropListingItem.variety || '',
      coverImage: coverImage,
      packingType,
      quantity: finalQty,
      unit: unit || cropListingItem.unit || 'quintal',
      pricePerUnit: price,
      itemSubtotal: finalQty * price,
      minOrderQuantity: cropListingItem.minOrderQuantity || 1,
      availableQuantity: maxAvailable
    });
  }

  setLocalCart(localItems);
  return {
    success: true,
    isCapped,
    message: isCapped
      ? `Quantity set to maximum available stock of ${maxAvailable} ${unit || 'quintal'}`
      : 'Item added to cart successfully',
    cart: {
      items: localItems,
      totalFarmersSubtotal: localItems.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0),
      grandTotal: localItems.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0)
    }
  };
}

// Update Cart Item Quantity/Unit
export async function updateCartItemService(cropListingId, quantity, unit) {
  const token = localStorage.getItem('khetsetu_auth_token');

  if (token) {
    try {
      const res = await apiFetch('/api/cart/item', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cropListingId, quantity, unit })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) return data;
      }
    } catch (err) {
      console.warn('API Update Cart item error:', err.message);
    }
  }

  // Local fallback
  let localItems = getLocalCart();
  const idx = localItems.findIndex((i) => i.cropListingId === cropListingId);
  let isCapped = false;
  let maxAvailable = 500;
  if (idx > -1) {
    maxAvailable = localItems[idx].availableQuantity || localItems[idx].availableQuantitySnapshot || 500;
    if (quantity <= 0) {
      localItems.splice(idx, 1);
    } else {
      let numQty = quantity;
      if (numQty > maxAvailable) {
        numQty = Math.max(1, maxAvailable);
        isCapped = true;
      }
      localItems[idx].quantity = numQty;
      if (unit) localItems[idx].unit = unit;
      localItems[idx].itemSubtotal = localItems[idx].quantity * localItems[idx].pricePerUnit;
    }
    setLocalCart(localItems);
  }

  return {
    success: true,
    isCapped,
    message: isCapped
      ? `Quantity set to maximum available stock of ${maxAvailable} ${unit || 'quintal'}`
      : 'Cart item updated',
    cart: {
      items: localItems,
      totalFarmersSubtotal: localItems.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0),
      grandTotal: localItems.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0)
    }
  };
}

// Remove item from cart
export async function removeFromCartService(cropListingId) {
  const token = localStorage.getItem('khetsetu_auth_token');

  const updateLocalStorageAfterRemoval = (targetId) => {
    let localItems = getLocalCart();
    localItems = localItems.filter((i) => (i.cropListingId || i.id) !== targetId);
    setLocalCart(localItems);
    try {
      localStorage.setItem('khetsetu_dealer_cart', JSON.stringify(localItems));
    } catch (e) {}
    return localItems;
  };

  if (token) {
    try {
      const res = await apiFetch(`/api/cart/item/${cropListingId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          updateLocalStorageAfterRemoval(cropListingId);
          return data;
        }
      }
    } catch (err) {
      console.warn('API Remove Cart item error:', err.message);
    }
  }

  const updatedLocal = updateLocalStorageAfterRemoval(cropListingId);

  return {
    success: true,
    cart: {
      items: updatedLocal,
      totalFarmersSubtotal: updatedLocal.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0),
      grandTotal: updatedLocal.reduce((acc, i) => acc + (i.pricePerUnit * i.quantity), 0)
    }
  };
}
