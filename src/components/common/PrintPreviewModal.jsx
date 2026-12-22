import React from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// Fenêtre d'aperçu/impression partagée (reçu, tableau imprimable...). Un vrai
// Dialog Radix plutôt qu'une div superposée à la main : l'empilement et la
// capture des clics sont gérés nativement, même si une autre fenêtre (Dialog)
// est déjà ouverte derrière — ce qu'une simple div en z-index ne garantit pas.
export default function PrintPreviewModal({ open, onClose, className, children }) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}>
      <DialogContent className={cn("max-w-5xl max-h-[90vh] overflow-y-auto p-6 pb-8", className)}>
        {children}
      </DialogContent>
    </Dialog>
  );
}
