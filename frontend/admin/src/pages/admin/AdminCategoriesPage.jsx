import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useCatalogStore } from '@/store/catalogStore';
import { CATEGORY_META, slugify } from '@/lib/catalogUtils';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { showActionFeedback } from '../../../../../shared/actionFeedback.js';

export default function AdminCategoriesPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const customCategories = useCatalogStore((s) => s.customCategories);
  const builtCategories = useCatalogStore((s) => s.getCategories());
  const addCategory = useCatalogStore((s) => s.addCategory);
  const deleteCategory = useCatalogStore((s) => s.deleteCategory);

  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    const catId = slugify(id.trim() || name);
    if (!catId || !name.trim()) {
      setError('Enter a category name and a valid slug.');
      return;
    }
    setIsSaving(true);
    try {
      await addCategory({ id: catId, name: name.trim() });
      setName('');
      setId('');
      showActionFeedback('Category saved successfully.');
    } catch (saveError) {
      setError(saveError.message || 'Could not create category.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (categoryId) => {
    setError('');
    try {
      await deleteCategory(categoryId);
      showActionFeedback('Category deleted successfully.');
    } catch (deleteError) {
      setError(deleteError.message || 'Could not delete category.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 md:space-y-6 animate-fade-in">
      <AdminBackButton />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#C9A84C]">
            Catalog management
          </p>
          <h1 className={`font-display text-2xl font-bold tracking-tight md:text-3xl ${isLight ? 'text-gray-900' : 'text-white'}`}>
            Categories
          </h1>
          <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
            Add custom categories for new product types
          </p>
        </div>
        <div className={`rounded-xl border px-4 py-2 ${
          isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-white/[0.03]'
        }`}>
          <p className={`text-[10px] font-semibold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
            Total categories
          </p>
          <p className={`mt-0.5 text-lg font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
            {builtCategories.length}
          </p>
        </div>
      </header>

      <form onSubmit={handleAdd} className={`panel space-y-4 p-4 md:p-5 ${
        isLight ? 'bg-white' : 'bg-[#151515]'
      }`}>
        <div>
          <h2 className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>Add category</h2>
          <p className={`mt-1 text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
            Create a custom category for products in your catalog.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="category-name" className={`mb-1.5 block text-xs font-medium ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
              Name *
            </label>
            <input
              id="category-name"
              className={`input-field min-h-11 w-full rounded-xl focus:border-[#C9A84C]/60 focus:ring-2 focus:ring-[#C9A84C]/20 ${
                isLight ? 'bg-gray-50 border-gray-200 text-gray-900 focus:bg-white' : 'bg-black/20 border-white/10 text-white'
              }`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Energy Drinks"
              required
            />
          </div>
          <div>
            <label htmlFor="category-id" className={`mb-1.5 block text-xs font-medium ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
              ID (slug)
            </label>
            <input
              id="category-id"
              className={`input-field min-h-11 w-full rounded-xl focus:border-[#C9A84C]/60 focus:ring-2 focus:ring-[#C9A84C]/20 ${
                isLight ? 'bg-gray-50 border-gray-200 text-gray-900 focus:bg-white' : 'bg-black/20 border-white/10 text-white'
              }`}
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="auto from name"
            />
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={isSaving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C9A84C] px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-[#E5B860] disabled:cursor-wait disabled:opacity-60">
          <Plus className="h-4 w-4" />
          {isSaving ? 'Saving...' : 'Add category'}
        </button>
      </form>

      <section className={`panel overflow-hidden ${
        isLight 
          ? 'bg-white border-gray-200' 
          : 'bg-[#151515] border-white/10'
      }`}>
        <header className={`flex items-center justify-between gap-3 border-b px-4 py-3 md:px-5 ${
          isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-white/[0.03]'
        }`}>
          <h2 className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>All categories</h2>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            isLight ? 'bg-gray-200 text-gray-700' : 'bg-white/10 text-gray-300'
          }`}>{builtCategories.length}</span>
        </header>
        <ul className={`divide-y ${
          isLight ? 'divide-gray-200' : 'divide-white/5'
        }`}>
          {builtCategories.map((cat, index) => {
            const isCustom = customCategories.some((c) => c.id === cat.id);
            const isBuiltIn = Boolean(CATEGORY_META[cat.id]);
            return (
              <li key={cat.id} className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors md:px-5 ${
                isLight ? 'hover:bg-gray-50' : 'hover:bg-white/[0.03]'
              }`} style={{ animationDelay: `${index * 50}ms` }}>
                <div className="flex items-center gap-3">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <div className="min-w-0">
                    <p className={`font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>{cat.name}</p>
                    <p className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                      {cat.id} · {cat.count} products
                      {isBuiltIn && ' · built-in'}
                      {isCustom && ' · custom'}
                    </p>
                  </div>
                </div>
                {isCustom && !isBuiltIn && (
                  <button
                    onClick={() => {
                      if (window.confirm(`Delete category "${cat.name}"?`)) handleDelete(cat.id);
                    }}
                    className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
                    aria-label={`Delete ${cat.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

    </div>
  );
}
