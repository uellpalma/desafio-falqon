import { useEffect, useState } from "react";

/**
 * "Agora" que se atualiza sozinho: horários que passam enquanto a tela está aberta somem
 * das opções (EC-02). A API continua sendo a autoridade (RN-01).
 */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
