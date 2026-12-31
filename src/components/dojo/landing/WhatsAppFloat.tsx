import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

// Botão flutuante do WhatsApp do suporte na página inicial: aparece depois que a pessoa rola um pouco. O texto pronto
// diz "pelo site" para a support-inbox gravar a origem do contato como "site" (originFromText em origin.ts).
const WA_URL =
  "https://wa.me/551151040791?text=" +
  encodeURIComponent("Olá! Vim pelo site e quero conhecer o AMT Dojo Manager.");

export function WhatsAppFloat() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 640);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <AnimatePresence>
      {show ? (
        <motion.a
          href={WA_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar com a equipe AMT no WhatsApp"
          initial={{ opacity: 0, scale: 0.8, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 12 }}
          className="group fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-[#25D366] py-3 pl-3 pr-3 text-white shadow-[0_12px_30px_-8px_rgba(37,211,102,0.6)] transition-[padding] hover:pr-5 md:bottom-7 md:right-7"
        >
          <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0 fill-current" aria-hidden="true">
            <path d="M16.04 3C9.4 3 4 8.36 4 14.96c0 2.3.66 4.54 1.9 6.47L4 29l7.77-2.03a12.1 12.1 0 0 0 4.27.78h.01C22.68 27.75 28 22.39 28 15.79 28 9.2 22.68 3 16.04 3Zm0 22.6h-.01a10.1 10.1 0 0 1-5.13-1.4l-.37-.22-4.61 1.2 1.23-4.48-.24-.38a9.9 9.9 0 0 1-1.53-5.36c0-5.48 4.49-9.94 10.01-9.94 5.5 0 9.98 4.46 9.98 9.94 0 5.5-4.48 10.64-9.33 10.64Zm5.47-7.43c-.3-.15-1.77-.87-2.04-.97-.28-.1-.48-.15-.68.15-.2.3-.78.97-.95 1.17-.18.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.47-.89-.79-1.49-1.76-1.66-2.06-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.68-.51h-.58c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.48.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35Z" />
          </svg>
          <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-bold transition-[max-width] duration-300 group-hover:max-w-[12rem]">
            Fale com a gente
          </span>
        </motion.a>
      ) : null}
    </AnimatePresence>
  );
}
