/** A WhatsApp link with the outfit written out. The person still chooses who gets it. */
export const whatsappLink = (names: string[]) =>
  `https://wa.me/?text=${encodeURIComponent(`What do you think of this outfit?\n• ${names.join('\n• ')}\n(from WearWise)`)}`;
