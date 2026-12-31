import { isPhone } from "@/lib/contact";

/** Com celular, abre a conversa dele; sem, o WhatsApp mostra a lista de contatos. Ninguém precisa ter o app. */
export function openWhatsApp(text: string, contact = "") {
  const number = isPhone(contact) ? contact.slice(1) : "";
  window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}
