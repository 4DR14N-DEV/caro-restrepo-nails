import { formatPhone, whatsappLink } from "@caro/shared";

// El WhatsApp de Caro en las páginas que ve cualquiera: es su canal de contacto en la política de
// datos. Lo que necesita su número con sesión (avisarle de una reserva) lo recibe de la API.
const CARO_WHATSAPP = "+573007445676";

export const caroWhatsappNumber = `+57 ${formatPhone(CARO_WHATSAPP)}`;

export const askCaro = (text = "Hola Caro, tengo una duda.") => whatsappLink(CARO_WHATSAPP, text);
