export interface Example {
  id: 'tailor' | 'caterer' | 'barber';
  tab: string;
  prompt: string;
  /** A follow-up request, and what the preview says once it has been applied. */
  change: string;
  site: { name: string; menu: string[]; headline: string; intro: string; action: string; items: [string, string][] };
}

/** Made-up businesses. The landing page labels them as examples. */
export const EXAMPLES: Example[] = [
  {
    id: 'tailor',
    tab: 'Tailor',
    prompt: 'A website for my tailoring shop in Yaba. Show agbada and bridal styles with prices, and a WhatsApp button.',
    change: 'Use a lighter background',
    site: {
      name: 'Adire & Thread',
      menu: ['Styles', 'Prices', 'Visit'],
      headline: 'Cut for the day you’ll remember',
      intro: 'Agbada, aso oke and bridal wear, measured and sewn in Yaba.',
      action: 'Chat on WhatsApp',
      items: [['Agbada set', '₦85,000'], ['Bridal fitting', '₦150,000'], ['Senator suit', '₦45,000']],
    },
  },
  {
    id: 'caterer',
    tab: 'Caterer',
    prompt: 'A cheerful site for my small chops business in Abuja, with a menu, prices per tray and an order button.',
    change: 'Make it green instead',
    site: {
      name: 'Puff & Pepper',
      menu: ['Menu', 'Events', 'Order'],
      headline: 'Small chops, big trays',
      intro: 'Hot, fresh and on time for parties across Abuja.',
      action: 'Order a tray',
      items: [['Puff-puff, 50 pieces', '₦9,000'], ['Samosa & spring rolls', '₦18,000'], ['Peppered chicken', '₦25,000']],
    },
  },
  {
    id: 'barber',
    tab: 'Barber',
    prompt: 'A bold one-page site for my barbershop in Ibadan. Show opening hours, prices and a button to book a chair.',
    change: 'Switch to a dark look',
    site: {
      name: 'Ring Road Cuts',
      menu: ['Cuts', 'Hours', 'Book'],
      headline: 'Sharp by noon.',
      intro: 'Walk in Monday to Saturday, 9am to 8pm.',
      action: 'Book a chair',
      items: [['Skin fade', '₦5,000'], ['Cut and beard', '₦7,000'], ['Kids', '₦3,000']],
    },
  },
];
