import React, { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/lib/supabase';

export default function NotificationBell() {
  const [notificationCount, setNotificationCount] = useState(0);
  const [showDropdown, setShowDropdown] = useState(false);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    try {
      // Tu peux adapter cette requête selon ta structure de base de données
      // Pour l'instant, on simule juste un compteur
      
      // Exemple : compter les paiements en attente
      const { data: pendingPayments } = await supabase
        .from('payments')
        .select('id', { count: 'exact', head: true })
        .eq('payment_status', 'En attente');

      // Exemple : compter les notes non validées
      const { data: pendingGrades } = await supabase
        .from('grades')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'En attente');

      // Total des notifications (tu peux adapter selon tes besoins)
      const total = (pendingPayments?.length || 0) + (pendingGrades?.length || 0);
      setNotificationCount(total);

      // Notifications factices pour l'instant
      setNotifications([
        { id: 1, message: 'Nouveaux paiements en attente', time: 'Il y a 2h' },
        { id: 2, message: 'Notes à valider', time: 'Il y a 5h' },
      ]);
    } catch (error) {
      console.error('Erreur chargement notifications:', error);
    }
  };

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setShowDropdown(!showDropdown)}
        className="relative"
      >
        <Bell className="w-5 h-5" />
        {notificationCount > 0 && (
          <Badge 
            className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center p-0 bg-red-500 text-white text-xs"
          >
            {notificationCount > 9 ? '9+' : notificationCount}
          </Badge>
        )}
      </Button>

      {/* Dropdown des notifications */}
      {showDropdown && (
        <>
          {/* Overlay pour fermer */}
          <div 
            className="fixed inset-0 z-10" 
            onClick={() => setShowDropdown(false)}
          />
          
          {/* Menu */}
          <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-slate-200 z-20">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-800">Notifications</h3>
            </div>
            
            <div className="max-h-96 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  <Bell className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                  <p>Aucune notification</p>
                </div>
              ) : (
                notifications.map(notif => (
                  <div 
                    key={notif.id}
                    className="p-4 hover:bg-slate-50 border-b border-slate-100 cursor-pointer transition-colors"
                  >
                    <p className="text-sm text-slate-800">{notif.message}</p>
                    <p className="text-xs text-slate-500 mt-1">{notif.time}</p>
                  </div>
                ))
              )}
            </div>

            {notifications.length > 0 && (
              <div className="p-3 border-t border-slate-200 text-center">
                <button className="text-sm text-[#1e3a5f] hover:underline">
                  Voir toutes les notifications
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}