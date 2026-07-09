import React from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotificationBell() {
  return (
    <Button variant="ghost" size="icon">
      <Bell className="w-5 h-5" />
    </Button>
  );
}