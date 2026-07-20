import React, { createContext, useContext, useState, useCallback } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog';

const ConfirmContext = createContext();

export const useConfirm = () => {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error('useConfirm doit être utilisé dans ConfirmProvider');
  }
  return context;
};

// ✅ Remplace window.confirm() par une boîte de dialogue intégrée au design de l'app
// (au lieu d'une popup système générique titrée "gscongo"). Un seul dialogue est monté
// globalement ; confirm(message) renvoie une Promise<boolean> résolue au clic de l'utilisateur.
export const ConfirmProvider = ({ children }) => {
  const [request, setRequest] = useState(null); // { message, title, confirmLabel, destructive, resolve }

  const confirm = useCallback((message, options = {}) => {
    return new Promise((resolve) => {
      setRequest({
        message,
        title: options.title || 'Confirmer',
        confirmLabel: options.confirmLabel || 'Confirmer',
        destructive: options.destructive !== false,
        resolve
      });
    });
  }, []);

  const handleResult = (result) => {
    request?.resolve(result);
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={!!request} onOpenChange={(open) => { if (!open) handleResult(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{request?.title}</AlertDialogTitle>
            <AlertDialogDescription>{request?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => handleResult(false)}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleResult(true)}
              className={request?.destructive ? "bg-red-500 hover:bg-red-600" : ""}
            >
              {request?.confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
};
