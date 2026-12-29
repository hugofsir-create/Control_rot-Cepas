
import React, { useState, useMemo, useEffect } from 'react';
import { Pallet, Material, PalletItem, PalletStatus } from '../types.ts';
import { Button } from './ui/Button.tsx';
import { generatePalletSummary } from '../services/geminiService.ts';
import { 
  ArrowLeft, Plus, Trash2, Lock, Printer, Bot, Unlock, 
  X, Search, PackageSearch, Loader2, ClipboardCheck, Edit, FileText, Check
} from 'lucide-react';

interface PalletDetailProps {
  pallet: Pallet;
  materials: Material[];
  pallets?: Pallet[];
  onUpdatePallet: (updatedPallet: Pallet) => void;
  onAddOverflow?: (currentPallet: Pallet, overflowPalletsItems: PalletItem[][]) => void;
  onBack: () => void;
  onPrint: (pallet: Pallet) => void;
}

export const PalletDetail: React.FC<PalletDetailProps> = ({ 
  pallet, 
  materials, 
  pallets = [],
  onUpdatePallet, 
  onAddOverflow,
  onBack,
  onPrint 
}) => {
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [deliveryNumber, setDeliveryNumber] = useState('');
  const [tripNumber, setTripNumber] = useState('');
  const [note, setNote] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  
  const [isEditingNumber, setIsEditingNumber] = useState(false);
  const [tempNumber, setTempNumber] = useState(pallet.number.toString());

  useEffect(() => {
    setTempNumber(pallet.number.toString());
  }, [pallet.number]);

  const handleSaveNumber = () => {
    const val = parseInt(tempNumber, 10);
    if (isNaN(val) || val <= 0) {
      alert("Por favor introduce un número de pallet válido.");
      return;
    }
    if (pallets.some(p => p.id !== pallet.id && p.number === val)) {
      alert(`El pallet #${val} ya existe. Elige un número diferente.`);
      return;
    }
    onUpdatePallet({ ...pallet, number: val });
    setIsEditingNumber(false);
  };

  const isClosed = pallet.status === PalletStatus.CLOSED;
  const isRural = pallet.warehouse === 'LA_RURAL';
  const showPalletRemitoPanel = isRural && (isClosed || pallet.status === PalletStatus.REMITTED);

  const [tempPalletRemito, setTempPalletRemito] = useState(pallet.palletRemitoNumber || '');
  const [remitoSaved, setRemitoSaved] = useState(false);

  useEffect(() => {
    setTempPalletRemito(pallet.palletRemitoNumber || '');
  }, [pallet.palletRemitoNumber, pallet.id]);

  const handleSavePalletRemito = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = tempPalletRemito.trim().toUpperCase();
    if (cleaned.length > 64) {
      alert('El número de remito es demasiado largo (máximo 64 caracteres).');
      return;
    }
    onUpdatePallet({
      ...pallet,
      palletRemitoNumber: cleaned || undefined
    });
    setTempPalletRemito(cleaned);
    setRemitoSaved(true);
    setTimeout(() => setRemitoSaved(false), 2000);
  };

  const handleClearPalletRemito = () => {
    setTempPalletRemito('');
    onUpdatePallet({
      ...pallet,
      palletRemitoNumber: undefined
    });
  };

  const filteredMaterials = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return [];
    return materials.filter(m => 
      m.sku.toLowerCase().includes(query) || 
      m.description.toLowerCase().includes(query)
    ).slice(0, 5);
  }, [materials, searchQuery]);

  // Auto-select if exact SKU is typed
  useEffect(() => {
    const query = searchQuery.toUpperCase().trim();
    if (query && !selectedMaterial) {
      const match = materials.find(m => m.sku === query);
      if (match) {
        setSelectedMaterial(match);
        setSearchQuery('');
      }
    }
  }, [searchQuery, materials, selectedMaterial]);

  const handleAddItem = (e?: React.FormEvent) => {
    e?.preventDefault();
    
    let material = selectedMaterial;
    if (!material && searchQuery.trim()) {
      const match = materials.find(m => m.sku === searchQuery.toUpperCase().trim());
      if (match) material = match;
    }

    if (isClosed || !material || quantity <= 0) return;

    // Robust limit calculation
    const boxesPerPallet = material.boxesPerPallet ? Number(material.boxesPerPallet) : Infinity;
    const limit = (isNaN(boxesPerPallet) || boxesPerPallet <= 0) ? Infinity : boxesPerPallet;
    
    const currentTotal = pallet.items.reduce((sum, item) => sum + Number(item.quantity), 0);
    const spaceLeft = limit === Infinity ? Infinity : Math.max(0, limit - currentTotal);

    console.log(`[LogiPro Debug] SKU: ${material.sku}, Limit: ${limit}, Current: ${currentTotal}, SpaceLeft: ${spaceLeft}, Adding: ${quantity}`);

    if (quantity <= spaceLeft || limit === Infinity) {
      const newItem: PalletItem = {
        id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
        sku: material.sku,
        description: material.description,
        quantity: quantity,
        deliveryNumber: deliveryNumber.toUpperCase(),
        tripNumber: tripNumber.toUpperCase(),
        note: note.toUpperCase()
      };
      onUpdatePallet({ ...pallet, items: [newItem, ...pallet.items] });
    } else {
      let remaining = quantity;
      const updatedItems = [...pallet.items];
      
      if (spaceLeft > 0 && spaceLeft !== Infinity) {
        updatedItems.unshift({
          id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
          sku: material.sku,
          description: material.description,
          quantity: spaceLeft,
          deliveryNumber: deliveryNumber.toUpperCase(),
          tripNumber: tripNumber.toUpperCase(),
          note: note.toUpperCase()
        });
        remaining -= spaceLeft;
      }
      
      const overflow: PalletItem[][] = [];
      while (remaining > 0) {
        const take = Math.min(remaining, limit);
        overflow.push([{
          id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
          sku: material.sku,
          description: material.description,
          quantity: take,
          deliveryNumber: deliveryNumber.toUpperCase(),
          tripNumber: tripNumber.toUpperCase(),
          note: note.toUpperCase()
        }]);
        remaining -= take;
      }
      
      console.log(`[LogiPro Debug] Splitting into ${overflow.length} additional pallets.`);
      
      if (onAddOverflow) {
        onAddOverflow({ ...pallet, items: updatedItems }, overflow);
      } else {
        onUpdatePallet({ ...pallet, items: updatedItems });
      }
    }

    setSelectedMaterial(null);
    setSearchQuery('');
    setQuantity(1);
    setDeliveryNumber('');
    setTripNumber('');
    setNote('');
  };

  const handleToggleStatus = async () => {
    if (pallet.status === PalletStatus.OPEN) {
      if (pallet.items.length === 0) {
        alert("El pallet no tiene materiales cargados.");
        return;
      }
      
      setIsGeneratingAI(true);
      try {
        const summary = await generatePalletSummary(pallet.items);
        onUpdatePallet({
          ...pallet,
          status: PalletStatus.CLOSED,
          closedAt: new Date().toISOString(),
          aiSummary: summary
        });
      } catch (err) {
        onUpdatePallet({
          ...pallet,
          status: PalletStatus.CLOSED,
          closedAt: new Date().toISOString()
        });
      } finally {
        setIsGeneratingAI(false);
      }
    } else {
      if (confirm("¿Reabrir pallet para edición?")) {
        onUpdatePallet({ ...pallet, status: PalletStatus.OPEN });
      }
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950">
      <div className="bg-zinc-900/80 backdrop-blur-md border-b border-zinc-800 px-4 lg:px-8 py-4 flex items-center justify-between shadow-2xl sticky top-0 z-40">
        <div className="flex items-center gap-4 lg:gap-6">
          <Button variant="ghost" onClick={onBack} className="p-3 bg-zinc-950/50 rounded-full hover:bg-zinc-800 transition-all">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-xl lg:text-2xl font-black italic tracking-tighter flex items-center gap-2 lg:gap-3">
              <span>PALLET</span>
              {isEditingNumber && !isClosed ? (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={tempNumber}
                    onChange={(e) => setTempNumber(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveNumber();
                      if (e.key === 'Escape') {
                        setTempNumber(pallet.number.toString());
                        setIsEditingNumber(false);
                      }
                    }}
                    className="w-16 bg-zinc-950 border border-amber-500 rounded px-1.5 py-0.5 text-amber-500 text-sm font-black italic outline-none focus:ring-1 focus:ring-amber-500"
                    autoFocus
                  />
                  <button
                    onClick={handleSaveNumber}
                    className="text-[10px] bg-amber-500 text-black px-1.5 py-0.5 rounded font-bold not-italic hover:bg-amber-400 transition-colors"
                  >
                    OK
                  </button>
                  <button
                    onClick={() => {
                      setTempNumber(pallet.number.toString());
                      setIsEditingNumber(false);
                    }}
                    className="text-[10px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded font-bold not-italic hover:bg-zinc-700 transition-colors"
                  >
                    X
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="text-amber-500">#{pallet.number}</span>
                  {!isClosed && (
                    <button
                      onClick={() => setIsEditingNumber(true)}
                      className="p-1 text-zinc-500 hover:text-amber-500 transition-colors"
                      title="Editar número de pallet"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              {pallet.warehouse === 'LA_RURAL' ? (
                <span className="text-[10px] tracking-widest px-2 py-0.5 rounded border font-black bg-zinc-800 text-zinc-300 border-zinc-700 uppercase">
                  Bodega La Rural
                </span>
              ) : (
                <span className="text-[10px] tracking-widest px-2 py-0.5 rounded border font-black bg-zinc-800 text-zinc-300 border-zinc-700 uppercase">
                  Cargas Cepas
                </span>
              )}
              {isRural && pallet.palletRemitoNumber && (
                <span className="text-[10px] tracking-widest px-2 py-0.5 rounded border font-black bg-zinc-800 text-amber-400 border-amber-500/30 uppercase font-mono">
                  Remito: {pallet.palletRemitoNumber}
                </span>
              )}
              {pallet.remitoNumber && (
                <span className="text-[10px] tracking-widest px-2 py-0.5 rounded border font-black bg-zinc-800 text-zinc-300 border-zinc-700 uppercase">
                  {isRural ? `Grupo #${pallet.remitoNumber}` : `Remito #${pallet.remitoNumber}`}
                </span>
              )}
              <span className={`text-[10px] tracking-widest px-2 py-0.5 rounded border font-black ${isClosed ? 'bg-zinc-800 text-zinc-400 border-zinc-700' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'}`}>
                {pallet.status}
              </span>
            </h1>
            <input 
              type="text"
              placeholder="REFERENCIA DE CARGA..."
              value={pallet.reference || ''}
              readOnly={isClosed}
              onChange={(e) => onUpdatePallet({...pallet, reference: e.target.value.toUpperCase()})}
              className="bg-transparent text-[10px] font-black text-zinc-500 uppercase tracking-widest focus:text-zinc-300 outline-none w-full"
            />
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => onPrint(pallet)} size="sm" className="hidden lg:flex">
             <Printer className="w-4 h-4 mr-2" /> Etiquetas
          </Button>
          <Button variant={isClosed ? 'secondary' : 'danger'} onClick={handleToggleStatus} disabled={isGeneratingAI} size="sm">
            {isGeneratingAI ? <Loader2 className="w-4 h-4 animate-spin" /> : isClosed ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span className="hidden lg:inline ml-2">{isClosed ? 'Reabrir' : 'Cerrar'}</span>
          </Button>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row p-3 lg:p-6 gap-4 lg:gap-6 overflow-y-auto lg:overflow-hidden min-h-0">
        {/* Asignación de Número de Remito para pallet cerrado (Solo Bodega La Rural) */}
        {showPalletRemitoPanel && (
          <div className="w-full lg:w-[340px] xl:w-[360px] flex-shrink-0 flex flex-col min-h-0">
            <form
              onSubmit={handleSavePalletRemito}
              className="bg-zinc-900 rounded-[1.75rem] border border-zinc-800 shadow-2xl p-5 space-y-4"
            >
              <div className="space-y-1">
                <h3 className="text-[10px] font-black text-zinc-400 uppercase tracking-widest italic flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-amber-500" /> Remito del Pallet
                </h3>
                <p className="text-[11px] text-zinc-500 leading-snug">
                  Asigna un número de remito independiente al <span className="text-zinc-300 font-bold">Pallet #{pallet.number}</span>.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">
                  Número de Remito
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={tempPalletRemito}
                  onChange={(e) => setTempPalletRemito(e.target.value)}
                  placeholder="EJ: 0004-00012345"
                  className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-700 text-amber-400 font-mono font-black text-sm rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none uppercase"
                />
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="submit"
                  className="flex-1 py-2.5 text-xs font-black uppercase rounded-xl"
                >
                  {remitoSaved ? (
                    <>
                      <Check className="w-4 h-4 mr-1.5" /> Guardado
                    </>
                  ) : (
                    'Guardar Remito'
                  )}
                </Button>
                {pallet.palletRemitoNumber && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleClearPalletRemito}
                    className="py-2.5 px-3 text-xs bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-red-400 rounded-xl"
                    title="Quitar número de remito"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>

              {pallet.palletRemitoNumber && (
                <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-xl flex items-center justify-between text-xs">
                  <span className="text-zinc-500 text-[10px] font-bold uppercase tracking-wider">Asignado</span>
                  <span className="font-mono font-black text-amber-400">{pallet.palletRemitoNumber}</span>
                </div>
              )}

              {pallet.remitoNumber && (
                <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-xl flex items-center justify-between text-xs">
                  <span className="text-zinc-500 text-[10px] font-bold uppercase tracking-wider">Grupo Remito</span>
                  <span className="font-mono font-bold text-zinc-300">#{pallet.remitoNumber}</span>
                </div>
              )}
            </form>
          </div>
        )}

        {/* Selector de Materiales */}
        {!isClosed && (
          <div className="w-full lg:w-[410px] xl:w-[440px] flex-shrink-0 flex flex-col lg:h-full min-h-0">
            <div className="bg-zinc-900 rounded-[1.75rem] border border-zinc-800 shadow-2xl flex flex-col max-h-full min-h-0">
              {/* Top: Search / Selected Material (outside scroll so dropdown never clips) */}
              <div className="p-4 lg:p-5 pb-3 flex-shrink-0 relative z-30 space-y-3 border-b border-zinc-800/60">
                <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-widest italic flex items-center gap-2">
                  <ClipboardCheck className="w-3.5 h-3.5 text-amber-500" /> Selección de Material
                </h3>
                
                <div className="relative">
                  {!selectedMaterial ? (
                    <div className="relative group">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600 group-focus-within:text-amber-500 transition-colors" />
                      <input 
                        type="text"
                        autoFocus
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="SKU O DESCRIPCIÓN..."
                        className="w-full pl-10 pr-4 py-2.5 bg-zinc-950 border border-zinc-800 text-sm text-white rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-black tracking-tighter placeholder:text-zinc-700 uppercase"
                      />
                      {filteredMaterials.length > 0 && (
                        <div className="absolute top-full mt-1.5 w-full bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl z-50 overflow-y-auto max-h-60 ring-1 ring-white/10">
                          {filteredMaterials.map(m => (
                            <button 
                              key={m.sku} 
                              onClick={() => { setSelectedMaterial(m); setSearchQuery(''); }}
                              className="w-full px-3.5 py-2.5 text-left hover:bg-amber-500/10 border-b border-zinc-800 last:border-0 group flex flex-col"
                            >
                              <span className="font-mono text-amber-500 text-xs font-black italic tracking-tighter group-hover:scale-[1.02] origin-left transition-transform">{m.sku}</span>
                              <span className="text-zinc-400 text-[10px] font-bold uppercase truncate">{m.description}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="px-3.5 py-2.5 bg-zinc-950 border-2 border-amber-500/40 rounded-xl flex justify-between items-center animate-in fade-in zoom-in duration-200">
                      <div className="overflow-hidden min-w-0">
                        <div className="font-mono text-amber-500 font-black text-base italic leading-tight truncate tracking-tighter">{selectedMaterial.sku}</div>
                        <div className="text-zinc-400 text-[10px] font-bold uppercase mt-0.5 truncate">{selectedMaterial.description}</div>
                        {selectedMaterial.boxesPerPallet && (
                          <div className="text-amber-500/70 text-[9px] font-black uppercase mt-0.5">Capacidad: {selectedMaterial.boxesPerPallet} cajas/pallet</div>
                        )}
                      </div>
                      <button onClick={() => setSelectedMaterial(null)} className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-500 hover:text-white ml-2 flex-shrink-0"><X className="w-4 h-4"/></button>
                    </div>
                  )}
                </div>
              </div>

              {/* Middle: Vertical Scrollable Form Fields */}
              <div className="flex-1 overflow-y-auto min-h-0 px-4 lg:px-5 py-3 space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Unidades</label>
                  <div className="flex flex-col gap-1.5">
                    <input 
                      type="number" 
                      min="1"
                      value={quantity}
                      onChange={(e) => setQuantity(parseInt(e.target.value) || 0)}
                      onKeyPress={(e) => e.key === 'Enter' && handleAddItem()}
                      className="w-full p-2 bg-zinc-950 border border-zinc-800 text-xl font-black text-amber-500 text-center rounded-xl focus:ring-2 focus:ring-amber-500 outline-none tabular-nums tracking-tighter"
                    />
                    {selectedMaterial?.boxesPerPallet && quantity > 0 && (
                      <div className="px-3 py-1 bg-amber-500/5 rounded-lg border border-amber-500/15 animate-in fade-in slide-in-from-top-1">
                        <p className="text-[9px] font-black text-amber-500/80 uppercase tracking-widest text-center">
                          Distribución estimada: {Math.ceil(quantity / selectedMaterial.boxesPerPallet)} Pallet(s)
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Viaje (Opcional)</label>
                    <input 
                      type="text"
                      value={tripNumber}
                      onChange={(e) => setTripNumber(e.target.value)}
                      placeholder="VIAJE..."
                      className="w-full p-2 bg-zinc-950 border border-zinc-800 text-xs font-bold text-zinc-300 rounded-xl focus:ring-1 focus:ring-amber-500 outline-none uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">
                      {isRural ? 'Remito (Opcional)' : 'Entrega (Opcional)'}
                    </label>
                    <input 
                      type="text"
                      value={deliveryNumber}
                      onChange={(e) => setDeliveryNumber(e.target.value)}
                      placeholder={isRural ? 'REMITO...' : 'ENTREGA...'}
                      className="w-full p-2 bg-zinc-950 border border-zinc-800 text-xs font-bold text-zinc-300 rounded-xl focus:ring-1 focus:ring-amber-500 outline-none uppercase"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Nota (Opcional)</label>
                  <input 
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="OBSERVACIONES..."
                    className="w-full p-2 bg-zinc-950 border border-zinc-800 text-xs font-bold text-zinc-300 rounded-xl focus:ring-1 focus:ring-amber-500 outline-none uppercase"
                  />
                </div>
              </div>

              {/* Bottom: Pinned Action Button */}
              <div className="p-4 lg:p-5 pt-3 border-t border-zinc-800/80 flex-shrink-0">
                <Button 
                  onClick={() => handleAddItem()} 
                  disabled={!selectedMaterial || quantity < 1} 
                  className="w-full py-3 text-base italic font-black rounded-xl"
                >
                  <Plus className="w-5 h-5 mr-2" /> Cargar Material
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Listado de Carga */}
        <div className="flex-1 min-h-[300px] lg:min-h-0 bg-zinc-900/40 border border-zinc-800 rounded-[2rem] flex flex-col overflow-hidden shadow-inner backdrop-blur-sm">
          <div className="p-6 border-b border-zinc-800 flex justify-between items-center bg-zinc-900/60">
             <h3 className="text-sm font-black text-zinc-300 uppercase italic tracking-widest flex items-center gap-3">
                <PackageSearch className="w-5 h-5 text-zinc-600" /> Manifiesto de Carga
             </h3>
             <span className="text-[10px] text-zinc-600 font-black uppercase tracking-tighter bg-zinc-950 px-3 py-1 rounded-full">{pallet.items.length} POSICIONES</span>
          </div>
          
          <div className="flex-1 overflow-y-auto overflow-x-hidden scroll-smooth">
             <table className="w-full text-left">
                <thead className="bg-zinc-950/50 sticky top-0 z-10 backdrop-blur-sm">
                  <tr>
                    <th className="p-3 text-[10px] font-black text-zinc-600 uppercase text-center w-24">CANT.</th>
                    <th className="p-3 text-[10px] font-black text-zinc-600 uppercase">DESCRIPCIÓN / SKU</th>
                    {!isClosed && <th className="p-3 text-[10px] font-black text-zinc-600 uppercase text-right w-16"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {pallet.items.map(item => (
                    <tr key={item.id} className="hover:bg-zinc-800/30 transition-all group animate-in slide-in-from-left-2 duration-200">
                      <td className="p-2 text-center text-3xl font-black italic text-amber-500 tracking-tighter tabular-nums">{item.quantity}</td>
                      <td className="p-2">
                        <div className="font-mono text-zinc-100 font-black text-base italic leading-none mb-0.5 uppercase tracking-tighter truncate max-w-[150px] lg:max-w-xs">{item.description}</div>
                        <div className="text-[8px] text-zinc-600 font-black uppercase tracking-widest flex flex-wrap items-center gap-x-2 gap-y-0.5">
                           <div className="flex items-center gap-1"><span className="text-zinc-500">SKU:</span> {item.sku}</div>
                           {item.tripNumber && <div className="flex items-center gap-1"><span className="text-zinc-500">VIAJE:</span> {item.tripNumber}</div>}
                           {item.deliveryNumber && <div className="flex items-center gap-1"><span className="text-zinc-500">{isRural ? 'REMITO:' : 'ENTREGA:'}</span> {item.deliveryNumber}</div>}
                           {item.note && <div className="flex items-center gap-1 text-amber-500/70"><span className="text-zinc-500">NOTA:</span> {item.note}</div>}
                           {materials.find(m => m.sku === item.sku)?.boxesPerPallet && (
                             <div className="flex items-center gap-1 text-amber-500/50">
                               <span className="text-zinc-500">PALLET:</span> 
                               {(item.quantity / (materials.find(m => m.sku === item.sku)?.boxesPerPallet || 1)).toFixed(2)} PLT
                             </div>
                           )}
                        </div>
                      </td>
                      {!isClosed && (
                        <td className="p-2 text-right">
                          <button 
                            onClick={() => { if(confirm('¿Eliminar material?')) onUpdatePallet({ ...pallet, items: pallet.items.filter(i => i.id !== item.id) }); }}
                            className="p-1.5 text-zinc-800 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {pallet.items.length === 0 && (
                    <tr><td colSpan={3} className="p-32 text-center text-zinc-800 font-black italic uppercase opacity-20 tracking-[0.5em]">Pallet Vacío</td></tr>
                  )}
                </tbody>
             </table>
          </div>

          {pallet.aiSummary && (
            <div className="p-6 lg:p-8 bg-zinc-950/80 border-t border-zinc-800 flex gap-4 lg:gap-6 items-start">
               <Bot className="w-8 h-8 text-amber-500 mt-1 flex-shrink-0" />
               <div className="min-w-0">
                  <span className="text-[10px] font-black text-zinc-600 uppercase tracking-widest mb-1 block italic">IA LOGIPRO SUMMARY</span>
                  <p className="text-sm text-zinc-300 italic font-bold leading-relaxed break-words">"{pallet.aiSummary}"</p>
               </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
