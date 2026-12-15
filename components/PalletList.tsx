
import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { Pallet, PalletStatus } from '../types.ts';
import { Button } from './ui/Button.tsx';
import { 
  Plus, Box, PackageOpen, Edit, Trash2, FileBarChart, 
  CheckSquare, Square, X, Lock, Trash, Printer, Download, Truck, RotateCcw
} from 'lucide-react';

interface PalletListProps {
  pallets: Pallet[];
  nextPalletNumber?: number;
  onResetPalletNumbers?: () => void;
  onAddPallet: () => void;
  onSelectPallet: (pallet: Pallet) => void;
  onDeletePallet: (id: string) => void;
  onBulkDelete: (ids: string[]) => void;
  onBulkClose: (ids: string[]) => void;
  onBulkPrint: (ids: string[]) => void;
  onBulkSend: (ids: string[]) => void;
  onOpenReport: () => void;
}

export const PalletList: React.FC<PalletListProps> = ({ 
  pallets, 
  nextPalletNumber,
  onResetPalletNumbers,
  onAddPallet, 
  onSelectPallet, 
  onDeletePallet,
  onBulkDelete,
  onBulkClose,
  onBulkPrint,
  onBulkSend,
  onOpenReport
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelect = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === pallets.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pallets.map(p => p.id));
    }
  };

  const handleBulkDelete = () => {
    if (confirm(`¿Eliminar ${selectedIds.length} pallets seleccionados?`)) {
      onBulkDelete(selectedIds);
      setSelectedIds([]);
    }
  };

  const handleBulkClose = () => {
    if (confirm(`¿Cerrar ${selectedIds.length} pallets seleccionados?`)) {
      onBulkClose(selectedIds);
      setSelectedIds([]);
    }
  };

  const handleBulkSend = () => {
    const closedPallets = pallets.filter(p => selectedIds.includes(p.id) && p.status === PalletStatus.CLOSED);
    if (closedPallets.length === 0) {
      alert('Solo se pueden despachar pallets CERRADOS.');
      return;
    }
    
    if (closedPallets.length < selectedIds.length) {
      if (!confirm(`${selectedIds.length - closedPallets.length} pallets no están cerrados y se omitirán. ¿Despachar los ${closedPallets.length} pallets cerrados?`)) {
        return;
      }
    } else {
      if (!confirm(`¿Despachar ${selectedIds.length} pallets seleccionados? Se generará un nuevo contenedor de envío.`)) {
        return;
      }
    }

    onBulkSend(closedPallets.map(p => p.id));
    setSelectedIds([]);
  };

  const handleExportExcel = () => {
    const selectedPallets = pallets.filter(p => selectedIds.includes(p.id));
    
    // Flatten data for Excel
    const data = selectedPallets.flatMap(p => 
      p.items.length > 0 
        ? p.items.map(item => ({
            'Pallet #': p.number,
            'Referencia': p.reference || '',
            'Estado': p.status,
            'Creado': new Date(p.createdAt).toLocaleString(),
            'Entrega': item.deliveryNumber,
            'Viaje': item.tripNumber,
            'SKU': item.sku,
            'Descripción': item.description,
            'Cantidad': item.quantity,
            'Nota': item.note || ''
          }))
        : [{
            'Pallet #': p.number,
            'Referencia': p.reference || '',
            'Estado': p.status,
            'Creado': new Date(p.createdAt).toLocaleString(),
            'Entrega': '',
            'Viaje': '',
            'SKU': '(VACÍO)',
            'Descripción': 'Pallet sin items',
            'Cantidad': 0,
            'Nota': ''
          }]
    );

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Pallets");
    
    // Generate filename with current date
    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `LOGIPRO_PALLETS_${dateStr}.xlsx`);
  };

  const totalUnits = pallets.reduce((acc, pallet) => {
    return acc + pallet.items.reduce((sum, item) => sum + item.quantity, 0);
  }, 0);

  return (
    <div className="p-6 max-w-7xl mx-auto relative">
      {/* Bulk Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 border border-amber-500/30 shadow-2xl rounded-2xl p-4 flex items-center gap-6 animate-in slide-in-from-bottom-4 duration-300">
          <div className="flex items-center gap-3 pr-6 border-r border-zinc-800">
            <div className="bg-amber-500 text-black font-black px-2 py-1 rounded text-xs">
              {selectedIds.length}
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-zinc-400">Seleccionados</span>
          </div>
          
          <div className="flex items-center gap-2 overflow-x-auto max-w-[50vw] md:max-w-none">
            <Button variant="secondary" size="sm" onClick={() => onBulkPrint(selectedIds)} className="bg-zinc-950 border-zinc-800 hover:text-amber-500 whitespace-nowrap">
              <Printer className="w-4 h-4 mr-2" /> Imprimir
            </Button>
            <Button variant="secondary" size="sm" onClick={handleExportExcel} className="bg-zinc-950 border-zinc-800 hover:text-blue-500 whitespace-nowrap">
              <Download className="w-4 h-4 mr-2" /> Excel
            </Button>
            <Button variant="secondary" size="sm" onClick={handleBulkSend} className="bg-zinc-950 border-zinc-800 hover:text-amber-500 whitespace-nowrap">
              <Truck className="w-4 h-4 mr-2" /> Despachar
            </Button>
            <Button variant="secondary" size="sm" onClick={handleBulkClose} className="bg-zinc-950 border-zinc-800 hover:text-emerald-500 whitespace-nowrap">
              <Lock className="w-4 h-4 mr-2" /> Cerrar
            </Button>
            <Button variant="danger" size="sm" onClick={handleBulkDelete} className="whitespace-nowrap">
              <Trash className="w-4 h-4 mr-2" /> Eliminar
            </Button>
            <button 
              onClick={() => setSelectedIds([])}
              className="ml-2 p-2 hover:bg-zinc-800 rounded-full text-zinc-500 transition-colors flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 gap-4">
        <div>
           <h2 className="text-2xl font-bold text-zinc-100">Cargas Cepas</h2>
           <p className="text-zinc-400">Gestión de carga y control de pallets de Cepas.</p>
        </div>
        <div className="flex gap-3 flex-wrap items-center">
           <div className="flex items-center gap-2 px-4 py-2 bg-zinc-900 rounded shadow-sm border border-zinc-800">
              <div className="w-2 h-2 rounded-full bg-amber-500"></div>
              <span className="text-sm font-medium text-zinc-300">Total Unid: {totalUnits}</span>
           </div>
           
           <Button variant="secondary" onClick={onOpenReport}>
             <FileBarChart className="w-4 h-4 mr-2" /> Resumen Inventario
           </Button>

           {onResetPalletNumbers && (
             <Button
               variant="secondary"
               onClick={onResetPalletNumbers}
               title="Reiniciar contador de pallets a #1 conservando los ya enviados en el historial"
               className="bg-zinc-900 border-zinc-800 hover:border-amber-500/40 text-zinc-300 hover:text-white"
             >
               <RotateCcw className="w-4 h-4 mr-2 text-amber-500" /> Reset a #1
             </Button>
           )}
           
           <Button onClick={onAddPallet}>
             <Plus className="w-4 h-4 mr-2" /> Nuevo Pallet{nextPalletNumber !== undefined ? ` (#${nextPalletNumber})` : ''}
           </Button>
        </div>
      </div>

      {pallets.length > 0 && (
        <div className="mb-4 flex items-center gap-2">
          <button 
            onClick={toggleSelectAll}
            className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            {selectedIds.length === pallets.length ? <CheckSquare className="w-4 h-4 text-amber-500" /> : <Square className="w-4 h-4" />}
            {selectedIds.length === pallets.length ? 'Deseleccionar Todo' : 'Seleccionar Todo'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {pallets.map((pallet) => {
          const isSelected = selectedIds.includes(pallet.id);
          return (
            <div 
              key={pallet.id} 
              className={`
                relative group bg-zinc-900 rounded-lg shadow-lg border transition-all hover:shadow-xl hover:bg-zinc-800 cursor-pointer hover:-translate-y-1 flex flex-col
                ${isSelected ? 'ring-2 ring-amber-500 border-amber-500/50' : ''}
                ${pallet.status === PalletStatus.CLOSED 
                  ? 'border-l-4 border-l-zinc-600 border-y-zinc-800 border-r-zinc-800' 
                  : 'border-l-4 border-l-amber-500 border-y-zinc-800 border-r-zinc-800'}
              `}
              onClick={() => onSelectPallet(pallet)}
            >
              {/* Checkbox Overlay */}
              <button 
                onClick={(e) => toggleSelect(pallet.id, e)}
                className={`absolute top-4 right-4 z-10 p-1 rounded transition-all ${isSelected ? 'text-amber-500' : 'text-zinc-700 group-hover:text-zinc-500'}`}
              >
                {isSelected ? <CheckSquare className="w-6 h-6" /> : <Square className="w-6 h-6" />}
              </button>

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-2">
                     <Box className={`w-5 h-5 ${pallet.status === PalletStatus.CLOSED ? 'text-zinc-500' : 'text-amber-500'}`} />
                     <h3 className="font-bold text-lg text-zinc-100">Pallet #{pallet.number}</h3>
                  </div>
                  <div className="mr-8"> {/* Space for checkbox */}
                    <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${pallet.status === PalletStatus.CLOSED ? 'bg-zinc-800 text-zinc-400 border border-zinc-700' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'}`}>
                      {pallet.status}
                    </span>
                  </div>
                </div>
                
                {pallet.reference && (
                  <div className="mb-3 px-2 py-1 bg-zinc-800 rounded border border-zinc-700 text-xs font-semibold text-zinc-300 truncate">
                    Ref: {pallet.reference}
                  </div>
                )}
                
                <div className="space-y-2 mb-4">
                  <p className="text-sm text-zinc-400">
                    <span className="font-medium text-zinc-200">{pallet.items.length}</span> items
                  </p>
                  <p className="text-sm text-zinc-400">
                    Total unid: <span className="font-medium text-zinc-200">{pallet.items.reduce((a,b) => a+b.quantity, 0)}</span>
                  </p>
                  {pallet.aiSummary && (
                    <p className="text-xs text-zinc-500 italic line-clamp-2 mt-2 border-t pt-2 border-zinc-800">
                      "{pallet.aiSummary}"
                    </p>
                  )}
                </div>

                <div className="text-xs text-zinc-500 pt-3 border-t border-zinc-800 flex justify-between items-center mt-auto">
                  <span>{new Date(pallet.createdAt).toLocaleDateString()}</span>
                  
                  <div className="flex items-center gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                     <button 
                        onClick={(e) => { e.stopPropagation(); onSelectPallet(pallet); }}
                        className="p-1.5 hover:bg-zinc-700 rounded text-zinc-400 hover:text-amber-500 transition-colors flex items-center gap-1"
                        title="Editar Pallet"
                     >
                        <Edit className="w-3 h-3" /> <span className="hidden sm:inline">Editar</span>
                     </button>
                     <button 
                        onClick={(e) => { e.stopPropagation(); onDeletePallet(pallet.id); }}
                        className="p-1.5 hover:bg-zinc-700 rounded text-zinc-400 hover:text-red-500 transition-colors flex items-center gap-1"
                        title="Eliminar Pallet"
                     >
                        <Trash2 className="w-3 h-3" /> <span className="hidden sm:inline">Eliminar</span>
                     </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {pallets.length === 0 && (
          <div className="col-span-full flex flex-col items-center justify-center py-20 text-zinc-600 border-2 border-dashed border-zinc-800 rounded-lg">
            <PackageOpen className="w-16 h-16 mb-4 text-zinc-700" />
            <p className="text-lg font-medium">No hay pallets creados.</p>
            <p className="text-sm">Crea uno nuevo para comenzar a cargar inventario.</p>
          </div>
        )}
      </div>
    </div>
  );
};
