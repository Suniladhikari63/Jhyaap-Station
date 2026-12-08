import { useState } from 'react';
import { Zap, Plus, X, Upload } from 'lucide-react';
import { useCatalogStore } from '@/store/catalogStore';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import CampaignProductPicker from '@/components/admin/CampaignProductPicker';
import { uploadProductImage } from '@/lib/backendAPI';
import { showActionFeedback } from '../../../../../shared/actionFeedback.js';

export default function AdminFlashSalePage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const products = useCatalogStore((s) => s.products);
  const flashSaleProductIds = useCatalogStore((s) => s.flashSaleProductIds);
  const customFlashSaleProducts = useCatalogStore((s) => s.flashSaleCustomProducts);
  const setFlashSaleProducts = useCatalogStore((s) => s.setFlashSaleProducts);
  const [showCustomUpload, setShowCustomUpload] = useState(false);
  const [customProduct, setCustomProduct] = useState({ name: '', price: '', startTime: '', endTime: '', image: '' });
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [campaignError, setCampaignError] = useState('');

  const flashSaleProducts = products.filter(p => flashSaleProductIds.includes(p.id));
  
  const allFlashSaleProducts = [...flashSaleProducts, ...customFlashSaleProducts.filter((product) => flashSaleProductIds.includes(product.id))];

  const addToFlashSale = async (productId) => {
    setCampaignError('');
    if (flashSaleProductIds.length >= 6) {
      setCampaignError('Maximum 6 flash sale products allowed.');
      return;
    }
    if (flashSaleProductIds.includes(productId)) return;
    try {
      await setFlashSaleProducts([...flashSaleProductIds, productId]);
      showActionFeedback('Flash sale products updated.');
    } catch (error) {
      setCampaignError(error.message || 'Could not update flash sale products.');
    }
  };

  const handleImageFile = async (file) => {
    if (!file) return;
    setUploadError('');
    setIsUploading(true);
    try {
      const data = await uploadProductImage(file);
      setCustomProduct((current) => ({ ...current, image: data.url }));
    } catch (error) {
      setUploadError(error.message || 'Image upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const removeFromFlashSale = async (productId) => {
    setCampaignError('');
    try {
      await setFlashSaleProducts(
        flashSaleProductIds.filter(id => id !== productId),
        customFlashSaleProducts.filter((product) => product.id !== productId),
      );
      showActionFeedback('Flash sale products updated.');
    } catch (error) {
      setCampaignError(error.message || 'Could not update flash sale products.');
    }
  };

  const handleAddCustomProduct = async () => {
    setCampaignError('');
    if (!customProduct.name || !customProduct.price || !customProduct.startTime || !customProduct.endTime) {
      setCampaignError('Please fill in all fields.');
      return;
    }
    if (flashSaleProductIds.length >= 6) {
      setCampaignError('Maximum 6 flash sale products allowed.');
      return;
    }
    const customId = `custom_flash_sale_${Date.now()}`;
    const product = {
      id: customId,
      name: customProduct.name,
      price: Number(customProduct.price),
      startTime: customProduct.startTime,
      endTime: customProduct.endTime,
      image: customProduct.image || '',
      isCustom: true
    };
    try {
      await setFlashSaleProducts([...flashSaleProductIds, customId], [...customFlashSaleProducts, product]);
      showActionFeedback('Custom flash sale product saved.');
      setCustomProduct({ name: '', price: '', startTime: '', endTime: '', image: '' });
      setShowCustomUpload(false);
    } catch (error) {
      setCampaignError(error.message || 'Could not add the custom flash sale product.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 animate-fade-in">
      <AdminBackButton />
      {(campaignError || uploadError) && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">
          {campaignError || uploadError}
        </p>
      )}
      
      <header className={`panel flex flex-col gap-5 border-[#C9A84C]/30 bg-gradient-to-r from-[#C9A84C]/15 via-[#C9A84C]/5 to-transparent p-5 shadow-xl shadow-[#C9A84C]/10 sm:flex-row sm:items-end sm:justify-between sm:p-7 ${
        isLight ? 'border-gray-200' : ''
      }`}>
        <div>
          <h1 className={`font-display text-3xl font-bold tracking-tight sm:text-4xl ${isLight ? 'text-gray-900' : 'text-white'}`}>Flash Sale Products</h1>
          <p className={`mt-2 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Manage products shown in Flash Sale section ({flashSaleProductIds.length}/6)</p>
        </div>
      </header>

      {/* Current Flash Sale Products */}
      <div className={`panel rounded-2xl border p-4 md:p-6 ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#0D0D0D]/50 border-white/10'
      }`}>
        <h2 className={`text-lg font-semibold mb-4 flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-white'}`}>
          <Zap className="h-5 w-5 text-[#C9A84C]" />
          Current Flash Sale Products
        </h2>
        {allFlashSaleProducts.length === 0 ? (
          <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>No flash sale products selected</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            {allFlashSaleProducts.map((product) => (
              <div key={product.id} className={`relative group p-3 rounded-lg border ${
                isLight 
                  ? 'bg-gray-50 border-gray-200' 
                  : 'bg-[#0A0A0A]/50 border-white/10'
              }`}>
                <button
                  onClick={() => removeFromFlashSale(product.id)}
                  className="absolute -top-2 -right-2 flex h-5 w-5 md:h-6 md:w-6 items-center justify-center rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors border-none cursor-pointer z-10"
                  title="Remove from flash sale"
                >
                  <X className="h-3 w-3 md:h-4 md:w-4" />
                </button>
                {product.image && (
                  <div className="aspect-square rounded-lg overflow-hidden mb-2">
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                  </div>
                )}
                <p className={`truncate text-sm font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{product.name}</p>
                <p className={`mt-1 text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Rs {product.price.toLocaleString()}</p>
                {product.startTime && product.endTime && (
                  <div className={`mt-2 text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                    <p>{new Date(product.startTime).toLocaleDateString()} {new Date(product.startTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                    <p>to {new Date(product.endTime).toLocaleDateString()} {new Date(product.endTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add to Flash Sale */}
      <div className={`panel rounded-2xl border p-4 md:p-6 ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#0D0D0D]/50 border-white/10'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className={`text-lg font-semibold flex items-center gap-2 ${isLight ? 'text-gray-900' : 'text-white'}`}>
            <Plus className="h-5 w-5 text-[#C9A84C]" />
            Add Catalog Products
          </h2>
          <button
            onClick={() => setShowCustomUpload(!showCustomUpload)}
            className="flex items-center gap-2 rounded-lg bg-[#C9A84C]/20 text-[#C9A84C] px-3 py-2 md:px-4 md:py-2 text-xs md:text-sm font-medium hover:bg-[#C9A84C]/30 transition-colors border-none cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 md:h-4 md:w-4" />
            Add Custom Product
          </button>
        </div>

        <CampaignProductPicker
          products={products}
          selectedIds={flashSaleProductIds}
          onAdd={addToFlashSale}
          campaignName="Flash Sale"
          isLight={isLight}
        />

        {showCustomUpload && (
          <div className={`mb-6 rounded-xl border p-4 sm:p-5 ${
            isLight 
              ? 'bg-gray-50 border-gray-200' 
              : 'bg-[#0A0A0A]/50 border-white/10'
          }`}>
            <h3 className={`text-sm font-semibold mb-4 ${isLight ? 'text-gray-900' : 'text-white'}`}>Add Custom Product</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>Product Name</label>
                <input
                  type="text"
                  value={customProduct.name}
                  onChange={(e) => setCustomProduct({ ...customProduct, name: e.target.value })}
                  placeholder="Enter product name"
                  className={`input-field w-full focus:border-[#C9A84C]/50 text-sm ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                />
              </div>
              <div>
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>Price (Rs)</label>
                <input
                  type="number"
                  value={customProduct.price}
                  onChange={(e) => setCustomProduct({ ...customProduct, price: e.target.value })}
                  placeholder="Enter price"
                  className={`input-field w-full focus:border-[#C9A84C]/50 text-sm ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                />
              </div>
              <div>
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>Start Time</label>
                <input
                  type="datetime-local"
                  value={customProduct.startTime}
                  onChange={(e) => setCustomProduct({ ...customProduct, startTime: e.target.value })}
                  className={`input-field w-full focus:border-[#C9A84C]/50 text-sm ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                />
              </div>
              <div>
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>End Time</label>
                <input
                  type="datetime-local"
                  value={customProduct.endTime}
                  onChange={(e) => setCustomProduct({ ...customProduct, endTime: e.target.value })}
                  className={`input-field w-full focus:border-[#C9A84C]/50 text-sm ${
                    isLight 
                      ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                      : 'bg-[#0A0A0A]/50 border-white/10 text-white'
                  }`}
                />
              </div>
              <div className="md:col-span-2">
                <label className={`mb-2 block text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-500'}`}>Product Image</label>
                <div className="flex flex-col gap-4 sm:flex-row">
                  <div className="flex-1">
                    <div className={`relative min-h-28 border-2 border-dashed rounded-lg p-4 text-center transition-colors ${
                      isLight 
                        ? 'border-gray-300 hover:border-gray-400' 
                        : 'border-white/20 hover:border-white/30'
                    }`}>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageFile(e.target.files[0])}
                        disabled={isUploading}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <Upload className={`mx-auto h-8 w-8 mb-2 ${isLight ? 'text-gray-400' : 'text-gray-500'}`} />
                      <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                        {isUploading ? 'Uploading...' : 'Click or drag image here'}
                      </p>
                    </div>
                  </div>
                  {customProduct.image && (
                    <div className="w-24 h-24 rounded-lg overflow-hidden border-2 border-[#C9A84C]/30">
                      <img src={customProduct.image} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                onClick={handleAddCustomProduct}
                className="btn-primary text-sm"
              >
                Add to Flash Sale
              </button>
              <button
                onClick={() => {
                  setShowCustomUpload(false);
                  setCustomProduct({ name: '', price: '', startTime: '', endTime: '', image: '' });
                }}
                className={`rounded-lg border px-3 py-2 md:px-4 md:py-2 text-xs md:text-sm font-medium transition-colors border-none cursor-pointer ${
                  isLight 
                    ? 'border-gray-200 text-gray-900 hover:bg-gray-100' 
                    : 'border-white/10 text-white hover:bg-white/5'
                }`}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
