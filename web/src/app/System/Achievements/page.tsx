'use client';

import { profileApi } from '@collexionis/lib/api';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

interface Achievement {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: string | null;
  iconUrl: string | null;
  xpReward: number;
  createdAt: string;
}

export default function SystemAchievementsPage() {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newAchievement, setNewAchievement] = useState({
    code: '',
    title: '',
    description: '',
    category: '',
    iconUrl: '',
    xpReward: 10,
  });
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await profileApi.getAllAchievements();
      setAchievements(
        (Array.isArray(data) ? data : []).map((entry) => ({
          id: String(entry.id || ''),
          code: String(entry.code || ''),
          title: String(entry.title || entry.name || entry.code || 'Achievement'),
          description: typeof entry.description === 'string' ? entry.description : null,
          category: typeof entry.category === 'string' ? entry.category : null,
          iconUrl: typeof entry.iconUrl === 'string' ? entry.iconUrl : null,
          xpReward: Number(entry.xpReward || 0),
          createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date(0).toISOString(),
        }))
      );
    } catch (error: any) {
      console.error('[AchievementsPage] Load error:', error);
      toast.error(error.message || 'Error cargando logros');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async () => {
    if (!newAchievement.code || !newAchievement.title) {
      toast.error('Code y Title son obligatorios');
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      await profileApi.createAchievement({
        ...newAchievement,
        xpReward: Number(newAchievement.xpReward || 0),
      });
      toast.success('Logro creado');
      setShowCreate(false);
      setNewAchievement({
        code: '',
        title: '',
        description: '',
        category: '',
        iconUrl: '',
        xpReward: 10,
      });
      await loadData();
    } catch (error: any) {
      toast.error(error.message || 'Error creando logro');
    } finally {
      setBusy(false);
    }
  };

  const categorizedAchievements: Record<string, Achievement[]> = {};
  achievements.forEach((ach) => {
    const cat = ach.category || 'General';
    if (!categorizedAchievements[cat]) categorizedAchievements[cat] = [];
    categorizedAchievements[cat].push(ach);
  });

  if (loading && achievements.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-muted-foreground">Cargando logros...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Logros del Sistema</h1>
          <p className="text-muted-foreground mt-2">
            Gestión de achievements globales ({achievements.length} logros registrados).
          </p>
        </div>
        <button
          onClick={() => setShowCreate(!showCreate)}
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm"
        >
          {showCreate ? 'Cancelar' : '+ Crear Logro'}
        </button>
      </div>

      {showCreate && (
        <div className="border rounded-lg p-5 bg-white shadow-sm space-y-3">
          <h3 className="font-semibold">Nuevo Logro</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Code (único)</label>
              <input
                type="text"
                placeholder="FIRST_COLLECTION"
                value={newAchievement.code}
                onChange={(e) =>
                  setNewAchievement((prev) => ({ ...prev, code: e.target.value }))
                }
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Title</label>
              <input
                type="text"
                placeholder="Primera Colección"
                value={newAchievement.title}
                onChange={(e) =>
                  setNewAchievement((prev) => ({ ...prev, title: e.target.value }))
                }
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                placeholder="Crea tu primera colección..."
                value={newAchievement.description}
                onChange={(e) =>
                  setNewAchievement((prev) => ({ ...prev, description: e.target.value }))
                }
                rows={2}
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Category</label>
              <input
                type="text"
                placeholder="Coleccionismo"
                value={newAchievement.category}
                onChange={(e) =>
                  setNewAchievement((prev) => ({ ...prev, category: e.target.value }))
                }
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">XP Reward</label>
              <input
                type="number"
                value={newAchievement.xpReward}
                onChange={(e) =>
                  setNewAchievement((prev) => ({
                    ...prev,
                    xpReward: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium mb-1">Icon URL</label>
              <input
                type="text"
                placeholder="https://..."
                value={newAchievement.iconUrl}
                onChange={(e) =>
                  setNewAchievement((prev) => ({ ...prev, iconUrl: e.target.value }))
                }
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
            </div>
          </div>
          <button
            onClick={handleCreate}
            disabled={busy}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 text-sm"
          >
            Crear Logro
          </button>
        </div>
      )}

      <div className="space-y-6">
        {Object.keys(categorizedAchievements).length === 0 && (
          <div className="border rounded-lg p-8 text-center text-muted-foreground">
            No hay logros registrados. Crea el primero.
          </div>
        )}
        {Object.entries(categorizedAchievements).map(([category, items]) => (
          <div key={category} className="border rounded-lg p-5 bg-white shadow-sm">
            <h2 className="text-lg font-semibold mb-4">{category}</h2>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {items.map((ach) => (
                <div key={ach.id} className="border rounded p-3 bg-slate-50 hover:bg-slate-100">
                  <div className="flex items-start gap-3">
                    {ach.iconUrl ? (
                      <img
                        src={ach.iconUrl}
                        alt={ach.title}
                        className="w-10 h-10 rounded object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded bg-slate-300 flex items-center justify-center text-xs">
                        🏆
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{ach.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {ach.description || 'Sin descripción'}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-blue-100 text-blue-800">
                          {ach.code}
                        </span>
                        <span className="text-xs text-green-600 font-medium">
                          +{ach.xpReward} XP
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
