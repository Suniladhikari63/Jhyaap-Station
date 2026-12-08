export const CATEGORY_META = {
	whiskey: { name: 'Whiskey', icon: 'Wine', color: '#c4841a' },
	vodka: { name: 'Vodka', icon: 'Droplets', color: '#94a3b8' },
	wine: { name: 'Wine', icon: 'Grape', color: '#9f1239' },
	beer: { name: 'Beer', icon: 'Beer', color: '#f59e0b' },
	rum: { name: 'Rum', icon: 'Flame', color: '#78350f' },
	gin: { name: 'Gin', icon: 'Leaf', color: '#10b981' },
	tequila: { name: 'Tequila', icon: 'Sun', color: '#fbbf24' },
	liqueur: { name: 'Liqueur', icon: 'Sparkles', color: '#d4a574' },
	brandy: { name: 'Brandy', icon: 'Wine', color: '#92400e' },
	mixers: { name: 'Mixers', icon: 'Droplets', color: '#38bdf8' },
	japanese: { name: 'Japanese', icon: 'Sun', color: '#dc2626' },
	tobacco: { name: 'Tobacco', icon: 'Flame', color: '#57534e' },
	glass: { name: 'Glassware', icon: 'Sparkles', color: '#a78bfa' },
	offers: { name: 'Offers', icon: 'BadgePercent', color: '#f43f5e' },
};

function cleanCategoryLabel(value) {
	return String(value ?? '')
		.replace(/[^\x00-\x7F]/g, '')
		.replace(/\s{2,}/g, ' ')
		.trim();
}

export function buildCategories(products, custom) {
	const counts = products.reduce((acc, product) => {
		acc[product.category] = (acc[product.category] || 0) + 1;
		return acc;
	}, {});
	const ids = new Set([...Object.keys(counts), ...custom.map((category) => category.id)]);

	return [...ids]
		.map((id) => {
			const customCategory = custom.find((category) => category.id === id);
			const meta = CATEGORY_META[id];
			const sample = products.find((product) => product.category === id);
			return {
				id,
				name: cleanCategoryLabel(customCategory?.name ?? meta?.name ?? id),
				icon: customCategory?.icon ?? meta?.icon ?? 'Package',
				color: customCategory?.color ?? meta?.color ?? '#64748b',
				count: counts[id] ?? 0,
				image: customCategory?.image ?? sample?.image ?? '',
			};
		})
		.filter((category) => category.count > 0 || custom.some((item) => item.id === category.id))
		.sort((a, b) => b.count - a.count);
}

export const DEFAULT_BANNERS = [];

export function slugify(text) {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 48);
}

export function generateId(prefix) {
	return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}