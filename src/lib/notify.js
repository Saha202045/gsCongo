import { toast } from "@/components/ui/use-toast";

// ✅ Remplace window.alert() par une notification intégrée au design de l'app
// (au lieu d'une popup système générique titrée "gscongo").
export function notify(message, { variant, duration = 5000 } = {}) {
  const { dismiss } = toast({ description: message, variant });
  if (duration) {
    setTimeout(() => dismiss(), duration);
  }
}
