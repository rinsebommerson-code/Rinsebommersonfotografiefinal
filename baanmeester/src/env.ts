/** Demoversie: voorbeelddata-knop zichtbaar, geen service worker, back-up via klembord. */
export const IS_DEMO = import.meta.env.VITE_DEMO === 'true'
export const SHOW_SAMPLE = import.meta.env.DEV || IS_DEMO
