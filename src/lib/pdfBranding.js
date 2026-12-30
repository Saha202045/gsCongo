import { getTheme } from '@/lib/themes';

// ✅ En-tête/pied de page communs à tous les documents PDF téléchargés, pour que
// chacun affiche le logo/nom de l'école (identité principale du document) dans la
// couleur du thème actif, avec un discret crédit logiciel en pied de page.

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

// Dessine le bandeau d'en-tête et renvoie la position Y à partir de laquelle
// le contenu (tableau, etc.) doit démarrer.
export function drawPdfHeader(doc, { title, subtitleLines = [], settings }) {
  const pageWidth = doc.internal.pageSize.getWidth();

  // En-tête personnalisé (image importée dans Paramètres) : remplace le bandeau
  // de couleur par défaut, l'école garde son propre entête (logo, coordonnées...).
  if (settings?.header_image_url) {
    let y = 6;
    try {
      const format = settings.header_image_url.includes('image/png') ? 'PNG' : 'JPEG';
      const props = doc.getImageProperties(settings.header_image_url);
      const margin = 10;
      let imgWidth = pageWidth - margin * 2;
      let imgHeight = (imgWidth * props.height) / props.width;
      const maxHeight = 32;
      if (imgHeight > maxHeight) {
        imgHeight = maxHeight;
        imgWidth = (imgHeight * props.width) / props.height;
      }
      const x = (pageWidth - imgWidth) / 2;
      doc.addImage(settings.header_image_url, format, x, y, imgWidth, imgHeight);
      y += imgHeight + 6;
    } catch (error) {
      console.error('En-tête personnalisé illisible pour le PDF:', error);
      y = 16;
    }

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(13);
    doc.setFont(undefined, 'bold');
    doc.text(title, pageWidth / 2, y, { align: 'center' });

    if (subtitleLines.length > 0) {
      doc.setFontSize(9);
      doc.setFont(undefined, 'normal');
      doc.text(subtitleLines.join('   •   '), pageWidth / 2, y + 6, { align: 'center' });
      y += 6;
    }

    doc.setDrawColor(200);
    doc.line(10, y + 5, pageWidth - 10, y + 5);
    doc.setFont(undefined, 'normal');
    return y + 13;
  }

  const theme = getTheme(settings?.theme_key);
  const [r, g, b] = hexToRgb(theme.primary);
  const schoolName = settings?.school_name;
  const bannerHeight = 26;

  doc.setFillColor(r, g, b);
  doc.rect(0, 0, pageWidth, bannerHeight, 'F');

  let textX = 10;
  if (settings?.logo_url) {
    try {
      const format = settings.logo_url.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(settings.logo_url, format, 8, 4, 18, 18);
      textX = 30;
    } catch (error) {
      console.error('Logo illisible pour le PDF:', error);
    }
  }

  doc.setTextColor(255, 255, 255);
  if (schoolName) {
    doc.setFontSize(13);
    doc.setFont(undefined, 'bold');
    doc.text(schoolName, textX, 12);
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text(title, textX, 19);
  } else {
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text(title, pageWidth / 2, 14, { align: 'center' });
  }

  if (subtitleLines.length > 0) {
    doc.setFontSize(8);
    doc.setFont(undefined, 'normal');
    doc.text(subtitleLines.join('   •   '), pageWidth / 2, schoolName ? 24 : 21, { align: 'center' });
  }

  doc.setTextColor(0, 0, 0);
  doc.setFont(undefined, 'normal');
  return bannerHeight + 8;
}

export function drawPdfFooter(doc) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(7);
  doc.setTextColor(150);
  doc.text('Généré par EduGestion', pageWidth - 10, pageHeight - 6, { align: 'right' });
}
