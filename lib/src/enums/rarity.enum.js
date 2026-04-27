"use strict";
/**
 * Enum y configuración de Rareza (Rarity)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RARITY_CONFIG = exports.Rarity = void 0;
exports.getRarityConfig = getRarityConfig;
var Rarity;
(function (Rarity) {
    Rarity["COMMON"] = "common";
    Rarity["UNCOMMON"] = "uncommon";
    Rarity["RARE"] = "rare";
    Rarity["EPIC"] = "epic";
    Rarity["LEGENDARY"] = "legendary";
    Rarity["MYTHIC"] = "mythic";
})(Rarity || (exports.Rarity = Rarity = {}));
exports.RARITY_CONFIG = {
    [Rarity.COMMON]: {
        label: 'Común',
        color: '#9CA3AF',
        badgeClass: 'bg-muted text-muted-foreground',
    },
    [Rarity.UNCOMMON]: {
        label: 'Infrecuente',
        color: '#10B981',
        badgeClass: 'bg-[hsl(var(--cx-success)/0.12)] text-[hsl(var(--cx-success))]',
    },
    [Rarity.RARE]: {
        label: 'Raro',
        color: '#3B82F6',
        badgeClass: 'bg-[hsl(var(--cx-info)/0.12)] text-[hsl(var(--cx-info))]',
    },
    [Rarity.EPIC]: {
        label: 'Épico',
        color: '#A855F7',
        badgeClass: 'bg-[hsl(var(--cx-secondary)/0.12)] text-[hsl(var(--cx-secondary))]',
    },
    [Rarity.LEGENDARY]: {
        label: 'Legendario',
        color: '#F59E0B',
        badgeClass: 'bg-[hsl(var(--cx-warning)/0.12)] text-[hsl(var(--cx-warning))]',
    },
    [Rarity.MYTHIC]: {
        label: 'Mítico',
        color: '#EC4899',
        badgeClass: 'bg-[hsl(var(--cx-accent)/0.12)] text-[hsl(var(--cx-accent))]',
    },
};
/**
 * Obtener configuración de rareza
 */
function getRarityConfig(rarity) {
    const key = (rarity || '').toLowerCase();
    return (exports.RARITY_CONFIG[key] || {
        label: rarity || 'N/A',
        color: '#9CA3AF',
        badgeClass: 'bg-gray-200 text-gray-800',
    });
}
