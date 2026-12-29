
// LogiPro Control - Main Application Component
import React, { useState, useEffect, useRef } from 'react';
import { Material, Pallet, ViewState, PalletStatus, ActivityLog, RuralRemito } from './types.ts';
import { MaterialMaster } from './components/MaterialMaster.tsx';
import { PalletList } from './components/PalletList.tsx';
import { PalletDetail } from './components/PalletDetail.tsx';
import { PrintLabel } from './components/PrintLabel.tsx';
import { ConsolidatedReport } from './components/ConsolidatedReport.tsx';
import { ActivityHistory } from './components/ActivityHistory.tsx';
import { LoadingScreen } from './components/LoadingScreen.tsx';
import { ContainerList } from './components/ContainerList.tsx';
import { InventoryComparison } from './components/InventoryComparison.tsx';
import { RuralWarehouse } from './components/RuralWarehouse.tsx';
// Added Button import to fix the "Cannot find name 'Button'" errors in the Settings modal
import { Button } from './components/ui/Button.tsx';
import { 
  Box, 
  Package as PalletIcon, 
  Database, 
  ClipboardList, 
  Download, 
  Upload, 
  Settings,
  X,
  ShieldCheck,
  History,
  Trash2,
  Truck,
  Home,
  FileSpreadsheet,
  Building2
} from 'lucide-react';

import { 
  onSnapshot, 
  collection, 
  setDoc, 
  doc, 
  deleteDoc, 
  getDocFromServer,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './services/firebase.ts';
import { 
  saveMaterialsToDatabase, 
  getLocalDatabaseMaterials 
} from './services/materialDatabase.ts';

const App: React.FC = () => {
  const [materialsLoaded, setMaterialsLoaded] = useState(false);
  const [palletsLoaded, setPalletsLoaded] = useState(false);
  const [containersLoaded, setContainersLoaded] = useState(false);
  const [ruralRemitosLoaded, setRuralRemitosLoaded] = useState(false);
  const [ruralMaterialsLoaded, setRuralMaterialsLoaded] = useState(false);
  const [logsLoaded, setLogsLoaded] = useState(false);
  const [isTimerFinished, setIsTimerFinished] = useState(false);

  const [view, setView] = useState<ViewState>('DASHBOARD');
  const [selectedPalletId, setSelectedPalletId] = useState<string | null>(null);
  const [bulkPrintIds, setBulkPrintIds] = useState<string[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [materials, localSetMaterials] = useState<Material[]>(() => getLocalDatabaseMaterials('materials'));
  const [pallets, localSetPallets] = useState<Pallet[]>([]);
  const [activityLogs, localSetActivityLogs] = useState<ActivityLog[]>([]);
  const [containers, localSetContainers] = useState<any[]>([]);
  const [ruralRemitos, localSetRuralRemitos] = useState<RuralRemito[]>([]);
  const [ruralMaterials, localSetRuralMaterials] = useState<Material[]>(() => getLocalDatabaseMaterials('ruralMaterials'));

  const isLoading = !isTimerFinished || !materialsLoaded || !palletsLoaded || !containersLoaded || !ruralRemitosLoaded || !ruralMaterialsLoaded || !logsLoaded;

  useEffect(() => {
    // Escuchar materiales en tiempo real desde la base de datos
    const unsubMaterials = onSnapshot(collection(db, 'materials'), (snapshot) => {
      const list: Material[] = [];
      snapshot.forEach(d => {
        const data = d.data();
        if (data.sku && data.description) {
          list.push({
            sku: String(data.sku).trim().toUpperCase(),
            description: String(data.description).trim().toUpperCase(),
            boxesPerPallet: data.boxesPerPallet ? Number(data.boxesPerPallet) : undefined
          });
        }
      });
      list.sort((a, b) => a.sku.localeCompare(b.sku));
      
      // Si Firestore está vacío pero hay datos en caché local, preservarlos
      if (snapshot.empty && list.length === 0) {
        const localCached = getLocalDatabaseMaterials('materials');
        if (localCached.length > 0) {
          localSetMaterials(localCached);
          saveMaterialsToDatabase('materials', localCached);
        } else {
          const defaultMaterials = [
            { sku: 'ELEC-100', description: 'MOTOR ELÉCTRICO TRIFÁSICO 10HP', boxesPerPallet: 24 },
            { sku: 'TUB-PVC-50', description: 'TUBO PVC PRESIÓN 50MM X 6M', boxesPerPallet: 100 },
          ];
          localSetMaterials(defaultMaterials);
          saveMaterialsToDatabase('materials', defaultMaterials);
        }
      } else {
        localSetMaterials(list);
        try {
          localStorage.setItem('logipro_db_materials_central', JSON.stringify(list));
        } catch {}
      }
      setMaterialsLoaded(true);
    }, (error) => {
      console.warn('Firestore materials offline, using local database cache', error);
      const cached = getLocalDatabaseMaterials('materials');
      if (cached.length > 0) localSetMaterials(cached);
      setMaterialsLoaded(true);
    });

    // Escuchar materiales de Bodega La Rural en tiempo real
    const unsubRuralMaterials = onSnapshot(collection(db, 'ruralMaterials'), (snapshot) => {
      const list: Material[] = [];
      snapshot.forEach(d => {
        const data = d.data();
        if (data.sku && data.description) {
          list.push({
            sku: String(data.sku).trim().toUpperCase(),
            description: String(data.description).trim().toUpperCase(),
            boxesPerPallet: data.boxesPerPallet ? Number(data.boxesPerPallet) : undefined
          });
        }
      });
      list.sort((a, b) => a.sku.localeCompare(b.sku));
      localSetRuralMaterials(list);
      try {
        localStorage.setItem('logipro_db_materials_rural', JSON.stringify(list));
      } catch {}
      setRuralMaterialsLoaded(true);
    }, (error) => {
      console.warn('Firestore ruralMaterials offline, using local database cache', error);
      const cached = getLocalDatabaseMaterials('ruralMaterials');
      if (cached.length > 0) localSetRuralMaterials(cached);
      setRuralMaterialsLoaded(true);
    });

    // Escuchar pallets en tiempo real
    const unsubPallets = onSnapshot(collection(db, 'pallets'), (snapshot) => {
      const list: Pallet[] = [];
      snapshot.forEach(d => list.push(d.data() as Pallet));
      localSetPallets(list);
      setPalletsLoaded(true);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'pallets');
      setPalletsLoaded(true);
    });

    // Escuchar containers en tiempo real
    const unsubContainers = onSnapshot(collection(db, 'containers'), (snapshot) => {
      const list: any[] = [];
      snapshot.forEach(d => list.push(d.data()));
      localSetContainers(list);
      setContainersLoaded(true);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'containers');
      setContainersLoaded(true);
    });

    // Escuchar remitos de Bodega La Rural en tiempo real
    const unsubRuralRemitos = onSnapshot(collection(db, 'ruralRemitos'), (snapshot) => {
      const list: RuralRemito[] = [];
      snapshot.forEach(d => list.push(d.data() as RuralRemito));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      localSetRuralRemitos(list);
      setRuralRemitosLoaded(true);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'ruralRemitos');
      setRuralRemitosLoaded(true);
    });

    // Escuchar logs de actividad en tiempo real
    const unsubLogs = onSnapshot(collection(db, 'activityLogs'), (snapshot) => {
      const list: ActivityLog[] = [];
      snapshot.forEach(d => list.push(d.data() as ActivityLog));
      list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      localSetActivityLogs(list.slice(0, 100)); // Limitar a los últimos 100
      setLogsLoaded(true);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'activityLogs');
      setLogsLoaded(true);
    });

    // Validar conexión al iniciar
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    }
    testConnection();

    return () => {
      unsubMaterials();
      unsubRuralMaterials();
      unsubPallets();
      unsubContainers();
      unsubRuralRemitos();
      unsubLogs();
    };
  }, []);

  const setMaterials = async (updater: React.SetStateAction<Material[]>) => {
    const resolved = typeof updater === 'function' ? updater(materials) : updater;
    localSetMaterials(resolved);
    await saveMaterialsToDatabase('materials', resolved, materials);
  };

  const setRuralMaterials = async (updater: React.SetStateAction<Material[]>) => {
    const resolved = typeof updater === 'function' ? updater(ruralMaterials) : updater;
    localSetRuralMaterials(resolved);
    await saveMaterialsToDatabase('ruralMaterials', resolved, ruralMaterials);
  };

  const sanitizePalletForFirestore = (pallet: Pallet): Record<string, any> => {
    const cleanItems = pallet.items.map(item => {
      const cleanItem: Record<string, any> = {};
      Object.entries(item).forEach(([k, v]) => {
        if (v !== undefined) cleanItem[k] = v;
      });
      return cleanItem;
    });

    const cleanPallet: Record<string, any> = {};
    Object.entries(pallet).forEach(([k, v]) => {
      if (k === 'items') {
        cleanPallet.items = cleanItems;
      } else if (v !== undefined) {
        cleanPallet[k] = v;
      }
    });
    return cleanPallet;
  };

  const setPallets = async (updater: React.SetStateAction<Pallet[]>) => {
    const resolved = typeof updater === 'function' ? updater(pallets) : updater;
    localSetPallets(resolved);

    const newIds = new Set(resolved.map(p => p.id));
    const toWrite: Pallet[] = [];
    const toDelete: string[] = [];

    for (const p of resolved) {
      const existing = pallets.find(old => old.id === p.id);
      if (!existing || JSON.stringify(existing) !== JSON.stringify(p)) {
        toWrite.push(p);
      }
    }

    if (resolved.length < pallets.length && pallets.length > 0) {
      for (const p of pallets) {
        if (!newIds.has(p.id)) {
          toDelete.push(p.id);
        }
      }
    }

    const CHUNK_SIZE = 400;
    const ops: Array<{ type: 'set'; pallet: Pallet } | { type: 'delete'; id: string }> = [
      ...toWrite.map(pallet => ({ type: 'set' as const, pallet })),
      ...toDelete.map(id => ({ type: 'delete' as const, id }))
    ];

    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const chunk = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.type === 'set') {
          batch.set(doc(db, 'pallets', op.pallet.id), sanitizePalletForFirestore(op.pallet));
        } else {
          batch.delete(doc(db, 'pallets', op.id));
        }
      }
      try {
        await batch.commit();
      } catch (e) {
        const hasDeletesOnly = chunk.every(op => op.type === 'delete');
        handleFirestoreError(
          e,
          hasDeletesOnly ? OperationType.DELETE : OperationType.WRITE,
          'pallets/batch'
        );
      }
    }
  };

  const setContainers = async (updater: React.SetStateAction<any[]>) => {
    const resolved = typeof updater === 'function' ? updater(containers) : updater;
    localSetContainers(resolved);

    const currentIds = new Set(containers.map(c => c.id));
    const newIds = new Set(resolved.map(c => c.id));

    // Guardar/Actualizar
    for (const c of resolved) {
      const existing = containers.find(old => old.id === c.id);
      if (!existing || JSON.stringify(existing) !== JSON.stringify(c)) {
        try {
          await setDoc(doc(db, 'containers', c.id), c);
        } catch (e) {
          handleFirestoreError(e, OperationType.WRITE, `containers/${c.id}`);
        }
      }
    }

    // Borrar eliminados (con salvaguarda de tamaño local y conexión viva)
    if (resolved.length < containers.length && containers.length > 0) {
      for (const c of containers) {
        if (!newIds.has(c.id)) {
          try {
            await deleteDoc(doc(db, 'containers', c.id));
          } catch (e) {
            handleFirestoreError(e, OperationType.DELETE, `containers/${c.id}`);
          }
        }
      }
    }
  };

  const setActivityLogs = async (updater: React.SetStateAction<ActivityLog[]>) => {
    const resolved = typeof updater === 'function' ? updater(activityLogs) : updater;
    localSetActivityLogs(resolved);

    const currentIds = new Set(activityLogs.map(l => l.id));
    const newIds = new Set(resolved.map(l => l.id));

    // Guardar/Actualizar
    for (const l of resolved) {
      const existing = activityLogs.find(old => old.id === l.id);
      if (!existing || JSON.stringify(existing) !== JSON.stringify(l)) {
        try {
          await setDoc(doc(db, 'activityLogs', l.id), l);
        } catch (e) {
          handleFirestoreError(e, OperationType.WRITE, `activityLogs/${l.id}`);
        }
      }
    }

    // Borrar eliminados (con salvaguarda de tamaño local y conexión viva)
    if (resolved.length < activityLogs.length && activityLogs.length > 0) {
      for (const l of activityLogs) {
        if (!newIds.has(l.id)) {
          try {
            await deleteDoc(doc(db, 'activityLogs', l.id));
          } catch (e) {
            handleFirestoreError(e, OperationType.DELETE, `activityLogs/${l.id}`);
          }
        }
      }
    }
  };

  const setRuralRemitos = async (updater: React.SetStateAction<RuralRemito[]>) => {
    const resolved = typeof updater === 'function' ? updater(ruralRemitos) : updater;
    localSetRuralRemitos(resolved);

    const currentIds = new Set(ruralRemitos.map(r => r.id));
    const newIds = new Set(resolved.map(r => r.id));

    // Guardar/Actualizar
    for (const r of resolved) {
      const existing = ruralRemitos.find(old => old.id === r.id);
      if (!existing || JSON.stringify(existing) !== JSON.stringify(r)) {
        try {
          await setDoc(doc(db, 'ruralRemitos', r.id), r);
        } catch (e) {
          handleFirestoreError(e, OperationType.WRITE, `ruralRemitos/${r.id}`);
        }
      }
    }

    // Borrar eliminados
    if (resolved.length < ruralRemitos.length && ruralRemitos.length > 0) {
      for (const r of ruralRemitos) {
        if (!newIds.has(r.id)) {
          try {
            await deleteDoc(doc(db, 'ruralRemitos', r.id));
          } catch (e) {
            handleFirestoreError(e, OperationType.DELETE, `ruralRemitos/${r.id}`);
          }
        }
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsTimerFinished(true);
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  // --- Handlers ---

  const addLog = (action: string, details?: string, type: ActivityLog['type'] = 'INFO') => {
    const newLog: ActivityLog = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
      timestamp: new Date().toISOString(),
      action,
      details,
      type
    };
    setActivityLogs(prev => [newLog, ...prev].slice(0, 100)); // Keep last 100 logs
  };

  const activeSeqCentral = pallets.filter(p => p.warehouse !== 'LA_RURAL' && !p.sequenceArchived);
  const nextCentralNumber = activeSeqCentral.length > 0
    ? Math.max(...activeSeqCentral.map(p => p.number)) + 1
    : 1;

  const activeSeqRural = pallets.filter(p => p.warehouse === 'LA_RURAL' && !p.sequenceArchived);
  const nextRuralNumber = activeSeqRural.length > 0
    ? Math.max(...activeSeqRural.map(p => p.number)) + 1
    : 1;

  const handleCreatePallet = () => {
    const nextNumber = nextCentralNumber;

    const newPallet: Pallet = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
      number: nextNumber,
      items: [],
      status: PalletStatus.OPEN,
      createdAt: new Date().toISOString(),
      warehouse: 'CENTRAL'
    };

    setPallets([newPallet, ...pallets]);
    setSelectedPalletId(newPallet.id);
    setView('PALLET_DETAIL');
    addLog('Pallet Creado', `Se inició el Pallet #${nextNumber} en Cargas Cepas`, 'SUCCESS');
  };

  // Creación específica para Bodega La Rural con numeración independiente
  const handleCreateRuralPallet = () => {
    const nextNumber = nextRuralNumber;

    const newPallet: Pallet = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
      number: nextNumber,
      items: [],
      status: PalletStatus.OPEN,
      createdAt: new Date().toISOString(),
      warehouse: 'LA_RURAL'
    };

    setPallets([newPallet, ...pallets]);
    setSelectedPalletId(newPallet.id);
    setView('PALLET_DETAIL');
    addLog('Pallet Rural Creado', `Se inició el Pallet #${nextNumber} en Bodega La Rural`, 'SUCCESS');
  };

  const handleResetPalletNumbers = (warehouse: 'CENTRAL' | 'LA_RURAL') => {
    const isRural = warehouse === 'LA_RURAL';
    const warehouseLabel = isRural ? 'Bodega La Rural' : 'Cargas Cepas';
    const whPallets = pallets.filter(p => (isRural ? p.warehouse === 'LA_RURAL' : p.warehouse !== 'LA_RURAL'));

    const isDispatchedOrRemitted = (p: Pallet) =>
      isRural
        ? (!!p.remitoNumber || p.status === PalletStatus.REMITTED || p.status === PalletStatus.SENT)
        : p.status === PalletStatus.SENT;

    const activePallets = whPallets
      .filter(p => !isDispatchedOrRemitted(p))
      .sort((a, b) => a.number - b.number || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const dispatchedUnarchived = whPallets.filter(p => isDispatchedOrRemitted(p) && !p.sequenceArchived);
    const activeNeedsRenumber = activePallets.some((p, idx) => p.number !== idx + 1);

    if (dispatchedUnarchived.length === 0 && !activeNeedsRenumber) {
      alert(`La numeración de pallets en ${warehouseLabel} ya comienza en #1.`);
      return;
    }

    const confirmMessage = activePallets.length > 0
      ? `¿Reiniciar la numeración de ${warehouseLabel} a #1?\n\n• Los ${dispatchedUnarchived.length} pallets ya enviados/remitidos se conservarán intactos en el historial.\n• Los ${activePallets.length} pallets activos actuales se renumerarán desde #1.\n• El próximo pallet nuevo será #${activePallets.length + 1}.`
      : `¿Reiniciar la numeración de ${warehouseLabel} a #1?\n\n• Los ${dispatchedUnarchived.length} pallets ya enviados/remitidos se conservarán intactos en el historial.\n• El próximo pallet que crees volverá a ser el Pallet #1.`;

    if (!confirm(confirmMessage)) return;

    const renumberMap = new Map<string, number>();
    activePallets.forEach((p, idx) => {
      renumberMap.set(p.id, idx + 1);
    });
    const archiveIds = new Set(dispatchedUnarchived.map(p => p.id));

    setPallets(prev => prev.map(p => {
      if (renumberMap.has(p.id)) {
        return { ...p, number: renumberMap.get(p.id)!, sequenceArchived: false };
      }
      if (archiveIds.has(p.id)) {
        return { ...p, sequenceArchived: true };
      }
      return p;
    }));

    addLog(
      'Numeración Reiniciada',
      `Se reinició el contador de pallets en ${warehouseLabel}. Próximo pallet: #${activePallets.length + 1}`,
      'INFO'
    );
  };

  // Agrupación con número de remito para Bodega La Rural
  const handleGroupRuralRemito = (palletIds: string[], remitoNumber: string, remitoDate: string, carrier?: string, note?: string) => {
    const nextNumber = ruralRemitos.length > 0 ? Math.max(...ruralRemitos.map(r => r.number)) + 1 : 1;
    const newRemitoId = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2);

    const newRemito: RuralRemito = {
      id: newRemitoId,
      number: nextNumber,
      remitoNumber: remitoNumber.trim().toUpperCase(),
      createdAt: new Date(remitoDate || Date.now()).toISOString(),
      palletIds: palletIds,
      carrier: carrier || '',
      note: note || ''
    };

    // Actualizar remitos
    setRuralRemitos([newRemito, ...ruralRemitos]);

    // Asignar número de remito y fecha a los pallets seleccionados
    setPallets(prev => prev.map(p => {
      if (palletIds.includes(p.id)) {
        return {
          ...p,
          status: PalletStatus.REMITTED,
          remitoNumber: remitoNumber.trim().toUpperCase(),
          remitoDate: new Date(remitoDate || Date.now()).toISOString(),
          remitoId: newRemitoId,
          sentAt: new Date().toISOString()
        };
      }
      return p;
    }));

    addLog('Remito La Rural', `Se agruparon ${palletIds.length} pallets bajo el Remito #${remitoNumber.trim().toUpperCase()}`, 'SUCCESS');
  };

  const handleUpdateRuralRemito = (updatedRemito: RuralRemito) => {
    setRuralRemitos(prev => prev.map(r => r.id === updatedRemito.id ? updatedRemito : r));
    // Sincronizar número de remito en los pallets
    setPallets(prev => prev.map(p => {
      if (p.remitoId === updatedRemito.id) {
        return { ...p, remitoNumber: updatedRemito.remitoNumber };
      }
      return p;
    }));
    addLog('Remito Actualizado', `Se actualizó el Remito #${updatedRemito.remitoNumber}`, 'INFO');
  };

  const handleDeleteRuralRemito = (remitoId: string) => {
    const target = ruralRemitos.find(r => r.id === remitoId);
    setRuralRemitos(prev => prev.filter(r => r.id !== remitoId));
    // Liberar los pallets asociados
    setPallets(prev => prev.map(p => {
      if (p.remitoId === remitoId) {
        return {
          ...p,
          status: PalletStatus.CLOSED,
          remitoNumber: undefined,
          remitoDate: undefined,
          remitoId: undefined
        };
      }
      return p;
    }));
    addLog('Remito Eliminado', `Se liberaron los pallets del Remito #${target?.remitoNumber}`, 'WARNING');
  };

  const handleBulkSend = (ids: string[]) => {
    const dispatchId = Math.random().toString(36).substring(2, 8).toUpperCase();
    const nextContainerNum = containers.length > 0 ? Math.max(...containers.map(c => c.number)) + 1 : 1;

    const newContainer = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
      number: nextContainerNum,
      dispatchId: dispatchId,
      createdAt: new Date().toISOString(),
      palletIds: ids,
      note: `Envío masivo de ${ids.length} pallets.`
    };

    setContainers([newContainer, ...containers]);
    setPallets(prev => prev.map(p => {
      if (ids.includes(p.id)) {
        return { ...p, status: PalletStatus.SENT, sentAt: new Date().toISOString(), containerId: newContainer.id };
      }
      return p;
    }));

    addLog('Despacho Generado', `Contenedor ${dispatchId} creado con ${ids.length} pallets`, 'SUCCESS');
    setView('CONTAINER_LIST');
  };

  const handleBackup = () => {
    const data = {
      materials,
      pallets,
      activityLogs,
      containers,
      ruralRemitos,
      ruralMaterials,
      exportedAt: new Date().toISOString(),
      version: '6.4'
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `LOGIPRO_BACKUP_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    addLog('Backup Exportado', 'Se generó una copia de seguridad del sistema', 'INFO');
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data.materials && data.pallets) {
          if (confirm('Esto reemplazará todos los datos actuales. ¿Continuar?')) {
            setMaterials(data.materials);
            setPallets(data.pallets);
            if (data.activityLogs) setActivityLogs(data.activityLogs);
            if (data.containers) setContainers(data.containers);
            if (data.ruralRemitos) setRuralRemitos(data.ruralRemitos);
            if (data.ruralMaterials) setRuralMaterials(data.ruralMaterials);
            alert('Datos restaurados con éxito.');
            setShowSettings(false);
            addLog('Sistema Restaurado', 'Se importó una copia de seguridad externa', 'WARNING');
          }
        } else {
          alert('El archivo no tiene un formato válido de LogiPro.');
        }
      } catch (err) {
        alert('Error al leer el archivo.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetData = () => {
    if (window.confirm('¿ESTÁS SEGURO? Esta acción eliminará TODOS los datos del sistema (Materiales, Pallets e Historial) de forma permanente.')) {
      setMaterials([]);
      setPallets([]);
      setActivityLogs([]);
      setContainers([]);
      setRuralRemitos([]);
      setRuralMaterials([]);
      localStorage.clear();
      addLog('SISTEMA', 'Reinicio total de la base de datos', 'INFO');
      setShowSettings(false);
      window.location.reload();
    }
  };

  // --- Render ---

  const renderContent = () => {
    switch (view) {
      case 'MATERIALS':
        return (
          <MaterialMaster 
            materials={materials} 
            setMaterials={(m) => { setMaterials(m); addLog('Maestro Actualizado', 'Se realizaron cambios en la base de materiales de Cepas', 'INFO'); }} 
            onBack={() => setView('DASHBOARD')} 
            title="Maestro Cepas"
            subtitle="Catálogo maestro de SKUs y descripciones para Cargas Cepas"
            warehouseBadge="Cargas Cepas"
          />
        );
      case 'RURAL_WAREHOUSE':
        return (
          <RuralWarehouse
            pallets={pallets.filter(p => p.warehouse === 'LA_RURAL')}
            materials={materials}
            ruralMaterials={ruralMaterials}
            setRuralMaterials={setRuralMaterials}
            remitos={ruralRemitos}
            nextPalletNumber={nextRuralNumber}
            onResetPalletNumbers={() => handleResetPalletNumbers('LA_RURAL')}
            onAddPallet={handleCreateRuralPallet}
            onSelectPallet={(p) => { setSelectedPalletId(p.id); setView('PALLET_DETAIL'); }}
            onDeletePallet={(id) => {
              if (confirm('¿Borrar pallet de Bodega La Rural?')) {
                const p = pallets.find(pal => pal.id === id);
                setPallets(prev => prev.filter(pal => pal.id !== id));
                addLog('Pallet Eliminado', `Se eliminó el Pallet #${p?.number} de Bodega La Rural`, 'DANGER');
              }
            }}
            onBulkDelete={(ids) => {
              setPallets(prev => prev.filter(p => !ids.includes(p.id)));
              addLog('Eliminación Masiva', `Se eliminaron ${ids.length} pallets de Bodega La Rural`, 'DANGER');
            }}
            onBulkClose={(ids) => {
              setPallets(prev => prev.map(p => {
                if (ids.includes(p.id) && p.status === PalletStatus.OPEN) {
                  return { ...p, status: PalletStatus.CLOSED, closedAt: new Date().toISOString() };
                }
                return p;
              }));
              addLog('Cierre Masivo', `Se cerraron ${ids.length} pallets de Bodega La Rural`, 'SUCCESS');
            }}
            onBulkPrint={(ids) => {
              setBulkPrintIds(ids);
              setView('PRINT_PREVIEW');
              addLog('Impresión Masiva', `Se generó vista de impresión para ${ids.length} pallets de Bodega La Rural`, 'INFO');
            }}
            onGroupWithRemito={handleGroupRuralRemito}
            onUpdateRemito={handleUpdateRuralRemito}
            onDeleteRemito={handleDeleteRuralRemito}
          />
        );
      case 'PALLET_DETAIL':
        const currentPallet = pallets.find(p => p.id === selectedPalletId);
        if (!currentPallet) return <div className="p-20 text-center opacity-50 font-black uppercase italic tracking-widest">Pallet No Encontrado</div>;
        const isRural = currentPallet.warehouse === 'LA_RURAL';
        const relevantPallets = pallets.filter(p =>
          (isRural ? p.warehouse === 'LA_RURAL' : p.warehouse !== 'LA_RURAL') &&
          !p.sequenceArchived &&
          (isRural
            ? (!p.remitoNumber && p.status !== PalletStatus.REMITTED && p.status !== PalletStatus.SENT)
            : p.status !== PalletStatus.SENT)
        );
        const relevantMaterials = isRural && ruralMaterials.length > 0 ? ruralMaterials : materials;

        return (
          <PalletDetail 
            pallet={currentPallet} 
            materials={relevantMaterials} 
            pallets={relevantPallets}
            onUpdatePallet={(p) => {
              // Log specific actions in PalletDetail
              const oldPallet = pallets.find(old => old.id === p.id);
              if (oldPallet) {
                if (oldPallet.status !== p.status) {
                  addLog(`Pallet #${p.number} ${p.status}`, `Estado cambiado a ${p.status}`, p.status === PalletStatus.CLOSED ? 'SUCCESS' : 'WARNING');
                } else if (oldPallet.items.length < p.items.length) {
                  const newItem = p.items[0];
                  addLog('Material Cargado', `${newItem.quantity}x ${newItem.sku} añadidos al Pallet #${p.number}`, 'INFO');
                } else if (oldPallet.items.length > p.items.length) {
                  addLog('Material Eliminado', `Se retiró un item del Pallet #${p.number}`, 'DANGER');
                } else if (oldPallet.palletRemitoNumber !== p.palletRemitoNumber) {
                  addLog(
                    'Remito Pallet Actualizado',
                    p.palletRemitoNumber
                      ? `Se asignó el Remito ${p.palletRemitoNumber} al Pallet #${p.number} (Bodega La Rural)`
                      : `Se quitó el número de remito del Pallet #${p.number} (Bodega La Rural)`,
                    'INFO'
                  );
                }
              }
              setPallets(prev => prev.map(old => old.id === p.id ? p : old));
            }} 
            onAddOverflow={(updatedCurrent, overflow) => {
              const count = overflow.length;
              
              setPallets(prev => {
                const whPallets = prev.filter(pal => (isRural ? pal.warehouse === 'LA_RURAL' : pal.warehouse !== 'LA_RURAL') && !pal.sequenceArchived);
                const currentMax = whPallets.length > 0 ? Math.max(...whPallets.map(p => p.number)) : 0;
                let nextNum = currentMax + 1;
                
                const newPallets: Pallet[] = overflow.map(items => ({
                  id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
                  number: nextNum++,
                  items: items,
                  status: PalletStatus.OPEN,
                  createdAt: new Date().toISOString(),
                  warehouse: isRural ? 'LA_RURAL' : 'CENTRAL'
                }));

                const updated = prev.map(p => p.id === updatedCurrent.id ? updatedCurrent : p);
                
                setTimeout(() => {
                  newPallets.forEach(np => {
                    addLog('Pallet Creado (Auto)', `Se inició el Pallet #${np.number} por exceso de capacidad (${isRural ? 'La Rural' : 'Central'})`, 'SUCCESS');
                  });
                  alert(`DISTRIBUCIÓN AUTOMÁTICA:\nSe han generado ${count} pallets adicionales.\nTotal de pallets para esta carga: ${count + 1}.`);
                }, 100);

                return [...newPallets.slice().reverse(), ...updated];
              });
            }}
            onBack={() => setView(isRural ? 'RURAL_WAREHOUSE' : 'DASHBOARD')} 
            onPrint={(p) => { 
              setBulkPrintIds([p.id]); 
              setView('PRINT_PREVIEW'); 
              addLog('Etiqueta Impresa', `Se generó vista de impresión para Pallet #${p.number}`, 'INFO'); 
            }} 
          />
        );
      case 'PRINT_PREVIEW':
         const printPallets = pallets.filter(p => bulkPrintIds.includes(p.id));
         if (printPallets.length === 0) return null;
         const isAnyRural = printPallets.some(p => p.warehouse === 'LA_RURAL');
         return <PrintLabel pallets={printPallets} onBack={() => {
           if (bulkPrintIds.length === 1 && selectedPalletId === bulkPrintIds[0]) {
             setView('PALLET_DETAIL');
           } else {
             setView(isAnyRural ? 'RURAL_WAREHOUSE' : 'DASHBOARD');
           }
         }} />;
      case 'CONSOLIDATED_REPORT':
        return <ConsolidatedReport pallets={pallets.filter(p => p.status !== PalletStatus.SENT)} materials={materials} onBack={() => setView('DASHBOARD')} />;
      case 'INVENTORY_COMPARISON':
        return <InventoryComparison pallets={pallets.filter(p => p.status !== PalletStatus.SENT)} materials={materials} onBack={() => setView('DASHBOARD')} onAddLog={addLog} />;
      case 'ACTIVITY_HISTORY':
        return <ActivityHistory logs={activityLogs} onBack={() => setView('DASHBOARD')} onClearLogs={() => setActivityLogs([])} />;
      case 'CONTAINER_LIST':
        return <ContainerList 
          containers={containers} 
          pallets={pallets} 
          onBack={() => setView('DASHBOARD')}
          onDeleteContainer={(id) => {
            setContainers(prev => prev.filter(c => c.id !== id));
            addLog('Despacho Eliminado', 'Se eliminó registro de despacho', 'DANGER');
          }}
          onUpdateContainer={(updatedContainer) => {
            setContainers(prev => prev.map(c => c.id === updatedContainer.id ? updatedContainer : c));
            addLog('Despacho Actualizado', `Se renombró el despacho a ${updatedContainer.dispatchId}`, 'INFO');
          }}
        />;
      case 'DASHBOARD':
      default:
        return <PalletList 
            pallets={pallets.filter(p => p.warehouse !== 'LA_RURAL' && p.status !== PalletStatus.SENT)} 
            nextPalletNumber={nextCentralNumber}
            onResetPalletNumbers={() => handleResetPalletNumbers('CENTRAL')}
            onAddPallet={handleCreatePallet} 
            onSelectPallet={(p) => { setSelectedPalletId(p.id); setView('PALLET_DETAIL'); }} 
            onDeletePallet={(id) => {
              if (confirm('¿Borrar pallet?')) {
                const p = pallets.find(pal => pal.id === id);
                setPallets(prev => prev.filter(pal => pal.id !== id));
                addLog('Pallet Eliminado', `Se eliminó el Pallet #${p?.number}`, 'DANGER');
              }
            }} 
            onBulkDelete={(ids) => {
              setPallets(prev => prev.filter(p => !ids.includes(p.id)));
              addLog('Eliminación Masiva', `Se eliminaron ${ids.length} pallets`, 'DANGER');
            }}
            onBulkClose={(ids) => {
              setPallets(prev => prev.map(p => {
                if (ids.includes(p.id) && p.status === PalletStatus.OPEN) {
                  return { ...p, status: PalletStatus.CLOSED, closedAt: new Date().toISOString() };
                }
                return p;
              }));
              addLog('Cierre Masivo', `Se cerraron ${ids.length} pallets`, 'SUCCESS');
            }}
            onBulkPrint={(ids) => {
              setBulkPrintIds(ids);
              setView('PRINT_PREVIEW');
              addLog('Impresión Masiva', `Se generó vista de impresión para ${ids.length} pallets`, 'INFO');
            }}
            onBulkSend={handleBulkSend}
            onOpenReport={() => setView('CONSOLIDATED_REPORT')} 
          />;
    }
  };

  if (view === 'PRINT_PREVIEW') return renderContent();

  return (
    <>
      {isLoading && <LoadingScreen />}
      <div className="flex h-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden">
      {/* Barra Lateral Optimizada para Tablets/Móviles */}
      <aside className="w-16 lg:w-72 bg-black border-r border-zinc-900 flex flex-col flex-shrink-0 z-30">
        <div className="h-20 flex items-center justify-center lg:justify-start lg:px-6 border-b border-zinc-900">
           <div className="bg-amber-500 p-2 rounded-xl">
              <PalletIcon className="w-6 h-6 text-black" />
           </div>
           <div className="ml-3 hidden lg:block">
              <h1 className="font-black text-xl italic tracking-tighter leading-none text-white">LOGI<span className="text-amber-500">PRO</span></h1>
           </div>
        </div>
        
        <nav className="flex-1 py-6 space-y-2 px-2 lg:px-4">
          {[
            { id: 'DASHBOARD', icon: Box, label: 'Cargas Cepas' },
            { id: 'RURAL_WAREHOUSE', icon: Building2, label: 'Bodega La Rural' },
            { id: 'CONTAINER_LIST', icon: Truck, label: 'Depósito / Salidas' },
            { id: 'MATERIALS', icon: Database, label: 'Maestro Materiales' },
            { id: 'CONSOLIDATED_REPORT', icon: ClipboardList, label: 'Inventario General' },
            { id: 'INVENTORY_COMPARISON', icon: FileSpreadsheet, label: 'Comparar Excel' },
            { id: 'ACTIVITY_HISTORY', icon: History, label: 'Historial' }
          ].map((item) => {
            const isSelected = view === item.id || 
              (view === 'PALLET_DETAIL' && (
                (item.id === 'RURAL_WAREHOUSE' && pallets.find(p => p.id === selectedPalletId)?.warehouse === 'LA_RURAL') ||
                (item.id === 'DASHBOARD' && pallets.find(p => p.id === selectedPalletId)?.warehouse !== 'LA_RURAL')
              ));

            return (
              <button 
                key={item.id}
                onClick={() => setView(item.id as ViewState)}
                className={`w-full flex items-center justify-between p-3 rounded-xl transition-all ${
                  isSelected 
                    ? 'bg-amber-600 text-white shadow-lg' 
                    : 'text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center">
                  <item.icon className="w-5 h-5 flex-shrink-0" />
                  <span className="ml-3 font-bold uppercase tracking-tight text-xs hidden lg:block">{item.label}</span>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-2 lg:p-4 space-y-2 border-t border-zinc-900">
          <button 
            onClick={() => setShowSettings(true)}
            className="w-full flex items-center justify-center lg:justify-start p-3 rounded-xl text-zinc-500 hover:bg-zinc-900 transition-all"
          >
            <Settings className="w-6 h-6 flex-shrink-0" />
            <span className="ml-3 font-bold uppercase tracking-tight text-xs hidden lg:block">Ajustes</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
        <div className="flex-1 overflow-y-auto bg-zinc-950">
           {renderContent()}
        </div>
      </main>

      {/* Modal de Ajustes y Copia de Seguridad */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-md rounded-[2.5rem] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-zinc-800 flex justify-between items-center bg-zinc-950/50 flex-shrink-0">
              <h3 className="font-black italic uppercase text-zinc-100 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-500" /> Seguridad de Datos
              </h3>
              <button onClick={() => setShowSettings(false)} className="text-zinc-500 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="space-y-4">
                <div className="p-4 bg-zinc-950 rounded-2xl border border-amber-500/25 space-y-2">
                  <p className="text-xs text-amber-500 font-bold uppercase tracking-widest">Navegación Rápida</p>
                  <Button 
                    onClick={() => {
                      setView('DASHBOARD');
                      setShowSettings(false);
                    }} 
                    className="w-full justify-start py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold border-amber-500"
                  >
                    <Home className="w-4 h-4 mr-3 text-black" /> Cargas Cepas (Almacén Cepas)
                  </Button>
                  <Button 
                    onClick={() => {
                      setView('RURAL_WAREHOUSE');
                      setShowSettings(false);
                    }} 
                    className="w-full justify-start py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold border-zinc-700"
                  >
                    <Building2 className="w-4 h-4 mr-3 text-amber-500" /> Bodega La Rural (Segundo Almacén)
                  </Button>
                </div>

                <div className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800">
                  <p className="text-xs text-zinc-500 mb-2 font-bold uppercase tracking-widest">Información del Sistema</p>
                  <div className="grid grid-cols-2 gap-2 text-[8px] font-black uppercase tracking-tighter text-zinc-600">
                    <div className="bg-zinc-900 p-2 rounded-lg border border-zinc-800">Versión: <span className="text-amber-500">6.4.0</span></div>
                    <div className="bg-zinc-900 p-2 rounded-lg border border-zinc-800">Bodegas: <span className="text-amber-500">2 ACTIVAS</span></div>
                    <div className="bg-zinc-900 p-2 rounded-lg border border-zinc-800">UUID Native: <span className={typeof crypto.randomUUID === 'function' ? 'text-amber-400' : 'text-red-400'}>{typeof crypto.randomUUID === 'function' ? 'SÍ' : 'NO'}</span></div>
                    <div className="bg-zinc-900 p-2 rounded-lg border border-zinc-800">Storage: <span className="text-amber-500">FIRESTORE CLOUD</span></div>
                  </div>
                </div>

                <div className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800">
                  <p className="text-xs text-zinc-500 mb-3 font-bold uppercase tracking-widest">Instalación PWA</p>
                  <Button 
                    variant="secondary" 
                    onClick={() => window.open(window.location.href, '_blank')} 
                    className="w-full justify-start py-3 bg-amber-500/10 text-amber-500 border-amber-500/20 hover:bg-amber-500 hover:text-black"
                  >
                    <ShieldCheck className="w-5 h-5 mr-3" /> Abrir para Instalar
                  </Button>
                  <p className="text-[9px] text-zinc-600 mt-2 font-medium uppercase tracking-tighter">
                    Si ya está instalada y no ves los cambios: Cierra la app, abre este enlace en el navegador y vuelve a instalar o refresca.
                  </p>
                </div>

                <div className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800">
                  <p className="text-xs text-zinc-500 mb-3 font-bold uppercase tracking-widest">Copia Local del Sistema</p>
                  <Button onClick={handleBackup} className="w-full justify-start py-3">
                    <Download className="w-5 h-5 mr-3" /> Exportar Base de Datos Completa
                  </Button>
                </div>

                <div className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800">
                  <p className="text-xs text-zinc-500 mb-3 font-bold uppercase tracking-widest">Restaurar Información</p>
                  <input type="file" ref={fileInputRef} onChange={handleRestore} accept=".json" className="hidden" />
                  <Button variant="secondary" onClick={() => fileInputRef.current?.click()} className="w-full justify-start py-3">
                    <Upload className="w-5 h-5 mr-3" /> Importar Archivo .JSON
                  </Button>
                </div>

                <div className="p-4 bg-red-950/20 rounded-2xl border border-red-900/30">
                  <p className="text-xs text-red-500/70 mb-3 font-bold uppercase tracking-widest">Zona de Peligro</p>
                  <Button 
                    variant="secondary" 
                    onClick={handleResetData} 
                    className="w-full justify-start py-3 text-red-500 border-red-900/50 hover:bg-red-500 hover:text-white"
                  >
                    <Trash2 className="w-5 h-5 mr-3" /> Resetear Todo el Sistema
                  </Button>
                </div>
              </div>
              <p className="text-[10px] text-center text-zinc-600 font-bold uppercase tracking-widest leading-relaxed mt-4">
                LogiPro utiliza almacenamiento en la nube en tiempo real (Cloud Firestore).<br/>Tus datos de Cargas Cepas y Bodega La Rural están sincronizados y seguros.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default App;
