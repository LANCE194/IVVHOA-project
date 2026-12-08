import QRCode from 'qrcode';

// QR codes are drawn locally (no third-party image service): they work
// offline in the desktop app and member codes never leave the device.
// Error-correction level H so a centre logo still scans.
export function qrDataUrl(value, size = 700, margin = 2) {
  return QRCode.toDataURL(String(value ?? ''), { width: size, margin, errorCorrectionLevel: 'H', color: { dark: '#000000', light: '#ffffff' } });
}
