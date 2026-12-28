// Only the newest request can update the catalog. Checkout owns its own status.
export function createCatalogLoader(fetchProducts, setProducts, setNotice) {
  let latest = 0;
  return async function refresh() {
    const request = ++latest;
    try {
      const items = await fetchProducts();
      if (request !== latest) return;
      setProducts(items);
      setNotice('');
    } catch {
      if (request === latest) setNotice('Catalog unavailable. Please retry.');
    }
  };
}
