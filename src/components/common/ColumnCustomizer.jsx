import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Settings, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export default function ColumnCustomizer({ columns, visibleColumns, onColumnsChange }) {
  const [open, setOpen] = useState(false);

  const toggleColumn = (columnKey) => {
    const newVisible = visibleColumns.includes(columnKey)
      ? visibleColumns.filter(k => k !== columnKey)
      : [...visibleColumns, columnKey];
    onColumnsChange(newVisible);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings className="w-4 h-4 mr-2" />
          Colonnes ({visibleColumns.length}/{columns.length})
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Personnaliser les colonnes</SheetTitle>
        </SheetHeader>
        <div className="mt-6 space-y-4">
          <p className="text-sm text-slate-600">
            Sélectionnez les colonnes à afficher dans le tableau
          </p>
          <div className="space-y-3">
            {columns.map((col) => (
              <div key={col.key} className="flex items-center gap-3">
                <Checkbox
                  id={col.key}
                  checked={visibleColumns.includes(col.key)}
                  onCheckedChange={() => toggleColumn(col.key)}
                />
                <label
                  htmlFor={col.key}
                  className="text-sm font-medium cursor-pointer"
                >
                  {col.label}
                </label>
              </div>
            ))}
          </div>
          <div className="pt-4 border-t">
            <Button
              onClick={() => onColumnsChange(columns.map(c => c.key))}
              variant="outline"
              className="w-full"
            >
              Tout sélectionner
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}