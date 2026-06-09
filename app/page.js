"use client";
import { useState, useRef, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import Barcode from "react-barcode";
import { createClient } from "@supabase/supabase-js";

// ✅ Supabase Configurations (Fixed Path Issue)
const SUPABASE_URL = "https://pysgrofnupdlkwybokfk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_6eeXX1Q9ZDQ5EWuH0KFVxQ_1tXx33E2"; 
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export default function RoyalAestheticPOS() {
  const [inventory, setInventory] = useState([]);
  const [cart, setCart] = useState([]);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [activeTab, setActiveTab] = useState("billing"); 
  const [holdCarts, setHoldCarts] = useState([]); 
  const [searchQuery, setSearchQuery] = useState("");
  
  const [totalSalesToday, setTotalSalesToday] = useState(0);
  const [billsCount, setBillsCount] = useState(0);
  const [currentDateTime, setCurrentDateTime] = useState({ date: "", time: "" });
  const [loading, setLoading] = useState(true);

  // FETCH DATA FROM DATABASE
  useEffect(() => {
    fetchSupabaseData();

    setCurrentDateTime({
      date: new Date().toLocaleDateString(),
      time: new Date().toLocaleTimeString()
    });

    const timer = setInterval(() => {
      setCurrentDateTime({
        date: new Date().toLocaleDateString(),
        time: new Date().toLocaleTimeString()
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const fetchSupabaseData = async () => {
    try {
      setLoading(true);
      
      // Fetch Inventory items safely
      const { data: items, error: prodError } = await supabase
        .from("inventory")
        .select("*");

      if (prodError) throw prodError;
      setInventory(items || []);

      // Fetch sales count safely using standard endpoint
      const { data: salesData, error: salesError } = await supabase
        .from("sales")
        .select("total_amount");

      if (!salesError && salesData) {
        const totalRev = salesData.reduce((sum, item) => sum + Number(item.total_amount || 0), 0);
        setTotalSalesToday(totalRev);
        setBillsCount(salesData.length);
      }
    } catch (err) {
      console.error("Supabase Client Error:", err.message);
    } finally {
      setLoading(false);
    }
  };

  // Form States for adding items
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newBarcode, setNewBarcode] = useState("");
  const [newSize, setNewSize] = useState("M");
  const [newColor, setNewColor] = useState("");
  const [newStock, setNewStock] = useState("");

  // Print Preview States
  const [selectedBarcode, setSelectedBarcode] = useState(null);
  const [selectedProductName, setSelectedProductName] = useState("");
  const [selectedProductPrice, setSelectedProductPrice] = useState(0);
  const [selectedProductSize, setSelectedProductSize] = useState("");

  const invoiceRef = useRef(null);
  const stickerRef = useRef(null);

  const handleBarcodeSubmit = async (e) => {
    e.preventDefault();
    if (!barcodeInput) return;

    const product = inventory.find((item) => item.barcode === barcodeInput);

    if (product) {
      if (product.stock > 0) {
        const updatedStock = product.stock - 1;
        
        setCart([...cart, { ...product, cart_id: Date.now() }]);
        setInventory(inventory.map(item => item.barcode === barcodeInput ? { ...item, stock: updatedStock } : item));
        setBarcodeInput("");

        await supabase
          .from("inventory")
          .update({ stock: updatedStock })
          .eq("id", product.id);
      } else {
        alert("Stock Alert: Out of stock!");
      }
    } else {
      alert(`Error: Barcode "${barcodeInput}" not found!`);
    }
  };

  const addItemToCartFromList = async (product) => {
    if (product.stock > 0) {
      const updatedStock = product.stock - 1;
      setCart([...cart, { ...product, cart_id: Date.now() }]);
      setInventory(inventory.map(item => item.id === product.id ? { ...item, stock: updatedStock } : item));

      await supabase
        .from("inventory")
        .update({ stock: updatedStock })
        .eq("id", product.id);
    } else {
      alert("Stock Alert: Out of stock!");
    }
  };

  const removeItemFromCart = async (cartId, originalId) => {
    const product = inventory.find(item => item.id === originalId);
    if (!product) return;
    
    const updatedStock = product.stock + 1;
    setCart(cart.filter(item => item.cart_id !== cartId));
    setInventory(inventory.map(item => item.id === originalId ? { ...item, stock: updatedStock } : item));

    await supabase
      .from("inventory")
      .update({ stock: updatedStock })
      .eq("id", originalId);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newName || !newPrice || !newBarcode) return;

    if (inventory.some(item => item.barcode === newBarcode)) {
      alert("Error: Barcode key already exists!");
      return;
    }

    const newProd = {
      name: newName,
      price: Math.floor(Number(newPrice)), 
      barcode: newBarcode,
      stock: Number(newStock) || 10,
      size: newSize,
      color: newColor || "Classic"
    };

    const { data, error } = await supabase
      .from("inventory")
      .insert([newProd])
      .select();

    if (!error && data) {
      setInventory([...inventory, data[0]]);
      alert("Cloud Inventory updated successfully!");
      setNewName(""); setNewPrice(""); setNewBarcode(""); setNewColor(""); setNewStock("");
    } else {
      alert("Database error: " + error.message);
    }
  };

  const handleHoldCart = () => {
    if (cart.length === 0) return;
    setHoldCarts([...holdCarts, { id: Date.now(), items: cart }]);
    setCart([]);
  };

  const handleRecoverCart = (id) => {
    const recovered = holdCarts.find(c => c.id === id);
    setCart([...cart, ...recovered.items]);
    setHoldCarts(holdCarts.filter(c => c.id !== id));
  };

  const handlePrint = useReactToPrint({
    contentRef: invoiceRef,
    onAfterPrint: async () => {
      const billTotal = total;
      
      setTotalSalesToday(prev => prev + billTotal);
      setBillsCount(prev => prev + 1);

      // Insert matching database constraint for multi-tenancy (tenant_id defaults to 1 for test setup)
      await supabase
        .from("sales")
        .insert([{ total_amount: billTotal, tenant_id: 1 }]);
      
      setCart([]);
    }
  });

  const handlePrintSticker = useReactToPrint({ contentRef: stickerRef });

  const triggerStickerPrint = (item) => {
    setSelectedBarcode(item.barcode);
    setSelectedProductName(item.name);
    setSelectedProductPrice(item.price);
    setSelectedProductSize(item.size);
    setTimeout(() => { handlePrintSticker(); }, 120);
  };

  const total = cart.reduce((sum, item) => sum + item.price, 0);
  const filteredInventory = inventory.filter(item => 
    item.name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    item.barcode?.includes(searchQuery)
  );

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#E5DECA] flex items-center justify-center text-[#8B4513] font-bold tracking-widest text-sm">
        👑 CONNECTING TO ROYAL CLOUD SERVER...
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#E5DECA] text-[#2C2519] font-sans antialiased overflow-hidden">
      
      {/* SIDEBAR */}
      <div className="w-64 bg-[#DCD4BD] border-r border-[#C8BEA3] flex flex-col justify-between shadow-sm z-10">
        <div>
          <div className="p-6 border-b border-[#C8BEA3] flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#8B4513] flex items-center justify-center font-serif text-lg font-black text-white shadow-sm">
              R
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#2C2519] tracking-wide font-sans">ROYAL KURTA</h2>
              <p className="text-[10px] text-[#6E634B] font-medium uppercase tracking-widest">PALACE TERMINAL</p>
            </div>
          </div>

          <nav className="p-4 space-y-1.5 mt-4">
            <button onClick={() => setActiveTab("billing")} className={`w-full flex items-center gap-3 text-xs uppercase font-semibold tracking-wider p-3 rounded-xl transition-all duration-200 ${activeTab === "billing" ? "bg-[#C8BEA3] text-[#2C2519] border-l-4 border-[#8B4513] font-bold" : "text-[#5C523A] hover:bg-[#C8BEA3]/50"}`}>
              <span>⚡</span> Counter Terminal
            </button>
            <button onClick={() => setActiveTab("inventory")} className={`w-full flex items-center gap-3 text-xs uppercase font-semibold tracking-wider p-3 rounded-xl transition-all duration-200 ${activeTab === "inventory" ? "bg-[#C8BEA3] text-[#2C2519] border-l-4 border-[#8B4513] font-bold" : "text-[#5C523A] hover:bg-[#C8BEA3]/50"}`}>
              <span>📦</span> Stock Manager
            </button>
            <button onClick={() => setActiveTab("analytics")} className={`w-full flex items-center gap-3 text-xs uppercase font-semibold tracking-wider p-3 rounded-xl transition-all duration-200 ${activeTab === "analytics" ? "bg-[#C8BEA3] text-[#2C2519] border-l-4 border-[#8B4513] font-bold" : "text-[#5C523A] hover:bg-[#C8BEA3]/50"}`}>
              <span>📊</span> Brand Analytics
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-[#C8BEA3] bg-[#C8BEA3]/20">
          <div className="flex items-center gap-2.5 bg-[#C8BEA3]/40 px-3 py-2.5 rounded-xl border border-[#C8BEA3]/30">
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
            <span className="text-[11px] font-medium text-[#4A3F29]">Cloud Safe Terminal</span>
          </div>
        </div>
      </div>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col overflow-hidden bg-[#E5DECA]">
        <header className="h-16 border-b border-[#C8BEA3] bg-[#DCD4BD]/40 backdrop-blur-md flex justify-between items-center px-8 z-10">
          <h1 className="text-sm font-bold uppercase tracking-widest text-[#2C2519]">
            {activeTab === "billing" && "Premium Checkout Hub"}
            {activeTab === "inventory" && "Stock Vault (Manager)"}
            {activeTab === "analytics" && "Brand Analytics"}
          </h1>
          <button onClick={fetchSupabaseData} className="text-[11px] font-mono bg-[#DCD4BD] text-[#2C2519] px-3 py-1 rounded-lg border border-[#C8BEA3] hover:bg-[#C8BEA3]">
            🔄 Refresh DB
          </button>
        </header>

        <div className="flex-1 overflow-auto p-6">
          {activeTab === "billing" && (
            <div className="flex h-full gap-6 items-stretch">
              <div className="flex-1 flex flex-col gap-4">
                <div className="grid grid-cols-3 gap-3">
                  <form onSubmit={handleBarcodeSubmit} className="col-span-2">
                    <input
                      type="text"
                      placeholder="Scan Barcode / Type ID..."
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      className="w-full px-4 py-3 bg-[#DCD4BD] border border-[#C8BEA3] rounded-xl text-[#2C2519] font-mono text-xs focus:outline-none focus:border-[#8B4513]"
                      autoFocus
                    />
                  </form>
                  <input
                    type="text"
                    placeholder="🔍 Quick Search Product..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full px-4 py-3 bg-[#DCD4BD] border border-[#C8BEA3] rounded-xl text-[#2C2519] text-xs focus:outline-none"
                  />
                </div>

                <div className="flex-1 grid grid-cols-5 gap-4 min-h-0">
                  <div className="col-span-3 bg-[#DCD4BD] border border-[#C8BEA3] rounded-2xl flex flex-col overflow-hidden shadow-sm">
                    <div className="p-4 bg-[#DCD4BD] border-b border-[#C8BEA3] flex justify-between items-center">
                      <h3 className="text-xs font-bold text-[#2C2519] uppercase tracking-wider">Active Items Counter</h3>
                      <span className="text-[11px] bg-[#C8BEA3] text-[#8B4513] font-bold px-2.5 py-0.5 rounded-full">{cart.length} Products</span>
                    </div>

                    <div className="flex-1 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#C8BEA3] bg-[#C8BEA3]/50 text-[#5C523A] font-bold uppercase tracking-wider text-[10px]">
                            <th className="p-3.5">Product Label</th>
                            <th className="p-3.5">Attributes</th>
                            <th className="p-3.5 text-right">Price</th>
                            <th className="p-3.5 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#C8BEA3]/50 text-[#2C2519]">
                          {cart.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="p-12 text-center text-[#5C523A] font-medium italic">Counter empty. Waiting for inputs...</td>
                            </tr>
                          ) : (
                            cart.map((item) => (
                              <tr key={item.cart_id} className="hover:bg-[#C8BEA3]/30">
                                <td className="p-3.5 font-semibold text-[#2C2519]">{item.name}</td>
                                <td className="p-3.5"><span className="bg-[#C8BEA3] text-[#2C2519] px-2 py-0.5 rounded text-[10px]">BC: {item.barcode} | Size: {item.size}</span></td>
                                <td className="p-3.5 text-right font-bold font-mono">Rs. {item.price}</td>
                                <td className="p-3.5 text-center">
                                  <button onClick={() => removeItemFromCart(item.cart_id, item.id)} className="text-rose-700 font-bold hover:text-rose-900 text-[11px]">Remove</button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="p-4 bg-[#DCD4BD] border-t border-[#C8BEA3]">
                      {holdCarts.length > 0 && (
                        <div className="flex gap-2 items-center mb-3 bg-[#C8BEA3]/30 p-2 rounded-xl border border-[#C8BEA3]">
                          <span className="text-[10px] text-[#5C523A] font-bold uppercase tracking-wider pl-1">Hold Queue:</span>
                          {holdCarts.map((c, idx) => (
                            <button key={c.id} onClick={() => handleRecoverCart(c.id)} className="bg-[#C8BEA3] text-[#2C2519] font-bold text-[10px] px-2.5 py-1 rounded-lg hover:bg-[#b0a68d]">Cart {idx + 1}</button>
                          ))}
                        </div>
                      )}
                      <div className="flex justify-between items-center mb-4 px-1">
                        <span className="text-[#5C523A] text-xs font-bold uppercase tracking-wider">Grand Net Total:</span>
                        <span className="text-2xl font-bold text-[#2C2519] font-mono">Rs. {total}</span>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={handleHoldCart} disabled={cart.length === 0} className="w-1/3 border border-[#C8BEA3] text-[#2C2519] font-bold p-2.5 rounded-xl hover:bg-[#C8BEA3] disabled:opacity-20 text-xs">HOLD BASKET</button>
                        <button onClick={handlePrint} disabled={cart.length === 0} className="w-2/3 bg-[#A0522D] text-white font-bold p-2.5 rounded-xl text-xs hover:bg-[#8B4513] disabled:opacity-20 uppercase tracking-wider flex items-center justify-center gap-1">⚡ PRINT BILL</button>
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2 bg-[#DCD4BD] p-4 flex flex-col overflow-hidden shadow-sm">
                    <h4 className="text-[10px] font-bold text-[#5C523A] uppercase tracking-widest mb-3 border-b border-[#C8BEA3] pb-2">→ Quick Catalog</h4>
                    <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                      {filteredInventory.map(prod => (
                        <button key={prod.id} onClick={() => addItemToCartFromList(prod)} disabled={prod.stock === 0} className="w-full text-left p-3 bg-[#E5DECA]/50 border border-[#C8BEA3] rounded-xl flex justify-between items-center disabled:opacity-30">
                          <div>
                            <p className="font-bold text-xs text-[#2C2519]">{prod.name}</p>
                            <p className="text-[10px] text-[#6E634B] font-mono mt-0.5">BC: {prod.barcode} | Size: {prod.size}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs font-bold font-mono">Rs. {prod.price}</p>
                            <p className={`text-[9px] font-bold mt-0.5 ${prod.stock <= 3 ? 'text-rose-700' : 'text-emerald-700'}`}>Stock: {prod.stock}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

             {/* LIVE TICKET PREVIEW WITH HYDRATION FIX */}
              <div className="w-80 bg-[#DCD4BD] border border-[#C8BEA3] rounded-2xl p-4 flex flex-col items-center shadow-sm overflow-hidden h-full">
                <span className="text-[10px] font-bold text-[#5C523A] mb-3 tracking-widest uppercase">Live Ticket Preview</span>
                <div className="flex-1 overflow-y-auto w-full flex justify-center bg-[#E5DECA] p-4 rounded-xl border border-[#C8BEA3]">
                  <div ref={invoiceRef} className="p-4 bg-white text-gray-900 w-[68mm] h-fit font-mono text-[9px] leading-tight flex flex-col rounded shadow-sm">
                    
                    {/* Brand Title */}
                    <div className="text-center font-bold text-xs uppercase tracking-wide text-black m-0 p-0">
                      ROYAL KURTA PALACE
                    </div>
                    
                    {/* Brand Logo */}
                    <div className="flex justify-center my-2">
                      <img 
                        src="/logo.jpg" 
                        alt="Royal Logo" 
                        className="w-14 h-14 object-contain rounded-full border border-gray-100 shadow-xs"
                        onError={(e) => { e.target.style.display = 'none'; }} 
                      />
                    </div>
                    
                    {/* Safe Client Side Live Rendering Dates */}
                    <div className="text-[8px] text-gray-500 space-y-0.5 mb-3 font-sans border-b border-gray-200 pb-2">
                      <div className="flex justify-between">
                        <span>Date: {currentDateTime.date || "Loading..."}</span> 
                        <span>Time: {currentDateTime.time || "Loading..."}</span>
                      </div>
                      <div>Terminal: Counter-01 Standard</div>
                    </div>

                    {/* Table Items */}
                    <table className="w-full text-left text-[9px] mb-3 font-mono">
                      <thead>
                        <tr className="border-b border-gray-300 text-gray-700 font-bold">
                          <th className="pb-1">Item Description</th>
                          <th className="pb-1 text-right">Price</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-gray-800">
                        {cart.map((item) => (
                          <tr key={item.cart_id}>
                            <td className="py-1">{item.name} ({item.size})</td>
                            <td className="py-1 text-right font-bold">Rs. {item.price}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Total Section */}
                    <div className="border-t border-gray-300 pt-2 mt-auto">
                      <div className="flex justify-between font-bold text-xs text-black font-mono">
                        <span>TOTAL PAYABLE:</span>
                        <span>Rs. {total}</span>
                      </div>
                    </div>

                    <div className="border-t border-dashed border-gray-300 my-3"></div>
                    
                    {/* Footer Content */}
                    <div className="text-center space-y-2">
                      <div className="text-[8.5px] font-black tracking-wider text-black font-sans uppercase">
                        THANK YOU FOR SHOPPING WITH US!
                      </div>
                      
                      <div className="text-[7.5px] text-gray-600 font-sans uppercase tracking-wide space-y-0.5">
                        <p className="leading-tight px-1">Shop no 113 Mezanine floor Emerald Tower Clifton Block 5 Karachi</p>
                        <p className="font-bold text-gray-800 font-mono text-[8px]">Mob: 03009777049</p>
                      </div>
                    </div>

                  </div>
                </div>
              </div>

            </div>
          )}

          {activeTab === "inventory" && (
            <div className="grid grid-cols-3 gap-6 h-full items-start">
              <div className="bg-[#DCD4BD] p-5 rounded-2xl border border-[#C8BEA3] shadow-sm">
                <h3 className="text-xs font-bold text-[#2C2519] mb-4 border-b border-[#C8BEA3] pb-2 uppercase tracking-wider">Add Product Code</h3>
                <form onSubmit={handleAddProduct} className="space-y-3.5 text-xs">
                  <div>
                    <label className="block text-[10px] text-[#5C523A] font-bold uppercase mb-1">Product Title</label>
                    <input type="text" placeholder="Luxury Silk Kurta" required value={newName} onChange={e => setNewName(e.target.value)} className="w-full p-2.5 bg-[#E5DECA] border border-[#C8BEA3] rounded-xl text-[#2C2519]"/>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-[#5C523A] font-bold uppercase mb-1">Retail Price (Rs.)</label>
                      <input type="number" placeholder="4500" required value={newPrice} onChange={e => setNewPrice(e.target.value)} className="w-full p-2.5 bg-[#E5DECA] border border-[#C8BEA3] rounded-xl text-[#2C2519]"/>
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5C523A] font-bold uppercase mb-1">Barcode Key</label>
                      <input type="text" placeholder="555" required value={newBarcode} onChange={e => setNewBarcode(e.target.value)} className="w-full p-2.5 bg-[#E5DECA] border border-[#C8BEA3] rounded-xl text-[#2C2519] font-mono"/>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-[#5C523A] font-bold uppercase mb-1">Size</label>
                      <select value={newSize} onChange={e => setNewSize(e.target.value)} className="w-full p-2.5 bg-[#E5DECA] border border-[#C8BEA3] rounded-xl text-[#2C2519]">
                        <option>S</option><option>M</option><option>L</option><option>XL</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5C523A] font-bold uppercase mb-1">Color Shade</label>
                      <input type="text" placeholder="Maroon" value={newColor} onChange={e => setNewColor(e.target.value)} className="w-full p-2.5 bg-[#E5DECA] border border-[#C8BEA3] rounded-xl text-[#2C2519]"/>
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5C523A] font-bold uppercase mb-1">Quantity</label>
                      <input type="number" placeholder="20" value={newStock} onChange={e => setNewStock(e.target.value)} className="w-full p-2.5 bg-[#E5DECA] border border-[#C8BEA3] rounded-xl text-[#2C2519]"/>
                    </div>
                  </div>
                  <button type="submit" className="w-full mt-2 bg-[#A0522D] text-white font-bold p-2.5 rounded-xl text-xs uppercase tracking-wider hover:bg-[#8B4513]">Save to Supabase DB</button>
                </form>
              </div>

              <div className="col-span-2 bg-[#DCD4BD] p-5 rounded-2xl border border-[#C8BEA3] flex flex-col shadow-sm">
                <h3 className="text-xs font-bold text-[#2C2519] mb-4 border-b border-[#C8BEA3] pb-2 uppercase tracking-wider">Cloud Registry</h3>
                <div className="overflow-y-auto max-h-[420px] bg-[#E5DECA] rounded-xl border border-[#C8BEA3]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#C8BEA3] bg-[#C8BEA3] text-[#5C523A] font-bold uppercase tracking-wider text-[10px] sticky top-0">
                        <th className="p-3.5">Barcode</th>
                        <th className="p-3.5">Title Label</th>
                        <th className="p-3.5">Metrics</th>
                        <th className="p-3.5">Valuation</th>
                        <th className="p-3.5 text-center">Sticker</th>
                        <th className="p-3.5 text-center">Supply Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C8BEA3]/40 text-[#2C2519]">
                      {inventory.map((item) => (
                        <tr key={item.id} className="hover:bg-[#C8BEA3]/20">
                          <td className="p-3.5 font-mono font-bold text-[#8B4513]">{item.barcode}</td>
                          <td className="p-3.5 font-bold text-[#2C2519]">{item.name}</td>
                          <td className="p-3.5"><span className="bg-[#C8BEA3] text-[#2C2519] px-2 py-0.5 rounded text-[10px] font-mono">{item.size} / {item.color}</span></td>
                          <td className="p-3.5 font-bold font-mono">Rs. {item.price}</td>
                          <td className="p-3.5 text-center">
                            <button onClick={() => triggerStickerPrint(item)} className="bg-[#8B4513] text-white font-bold text-[9px] px-2 py-1 rounded hover:bg-[#A0522D] uppercase">Print Sticker</button>
                          </td>
                          <td className="p-3.5 text-center">
                            {item.stock <= 3 ? (
                              <span className="text-rose-700 bg-rose-700/10 px-2 py-0.5 rounded-md font-bold text-[10px]">Low ({item.stock})</span>
                            ) : (
                              <span className="text-emerald-700 bg-emerald-700/10 px-2 py-0.5 rounded-md font-bold text-[10px]">Secure ({item.stock})</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "analytics" && (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-6">
                <div className="bg-[#DCD4BD] border border-[#C8BEA3] p-6 rounded-2xl shadow-sm">
                  <p className="text-[10px] text-[#5C523A] font-bold uppercase tracking-wider">Gross Revenue Today</p>
                  <p className="text-3xl font-mono font-bold text-[#2C2519] mt-2">Rs. {totalSalesToday}</p>
                </div>
                <div className="bg-[#DCD4BD] border border-[#C8BEA3] p-6 rounded-2xl shadow-sm">
                  <p className="text-[10px] text-[#5C523A] font-bold uppercase tracking-wider">Invoices Finalized</p>
                  <p className="text-3xl font-mono font-bold text-[#2C2519] mt-2">{billsCount} Orders</p>
                </div>
                <div className="bg-[#DCD4BD] border border-[#C8BEA3] p-6 rounded-2xl shadow-sm">
                  <p className="text-[10px] text-[#5C523A] font-bold uppercase tracking-wider">Database Nodes</p>
                  <p className="text-3xl font-mono font-bold text-emerald-700 mt-2">Supabase Active</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* STICKER TEMPLATE */}
      <div className="hidden">
        <style>{`
          @media print {
            @page { size: 50mm 30mm; margin: 0 !important; }
            body { margin: 0 !important; -webkit-print-color-adjust: exact; }
          }
        `}</style>
        <div ref={stickerRef} className="bg-white text-black flex flex-col items-center justify-between font-sans text-center overflow-hidden p-1" style={{ width: '50mm', height: '30mm', boxSizing: 'border-box', pageBreakInside: 'avoid' }}>
          <p className="text-[7px] font-black uppercase m-0 p-0 text-black">Royal Kurta Palace</p>
          <p className="text-[6px] font-bold text-gray-900 w-full truncate px-0.5 m-0">{selectedProductName}</p>
          {selectedBarcode && (
            <div className="w-full flex justify-center items-center my-0.5 transform scale-95 overflow-hidden">
              <Barcode value={selectedBarcode} width={0.9} height={20} fontSize={7} background="transparent" margin={0} displayValue={true} />
            </div>
          )}
          <div className="w-full flex justify-between items-center px-2 mb-0.5">
            <span className="text-[6px] font-black bg-gray-200 border border-gray-300 px-1 py-0.2 rounded-sm">SIZE: {selectedProductSize}</span>
            <span className="text-[8px] font-black font-mono text-black">Rs.{selectedProductPrice}</span>
          </div>
        </div>
      </div>

    </div>
  );
}