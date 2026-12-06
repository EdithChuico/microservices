import { useCallback, useEffect, useRef, useState } from 'react';

export function useRecords(resource) {
  const [records, setRecords] = useState([]);
  const [state, setState] = useState({ status: 'loading', error: '' });
  const active = useRef(null);

  const reload = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    setState({ status: 'loading', error: '' });
    try {
      const list = await resource.list(signal);
      if (active.current !== controller) return;
      if (!Array.isArray(list)) throw new Error('El servicio devolvió un listado inesperado.');
      setRecords(list);
      setState({ status: 'ready', error: '' });
    } catch (error) {
      if (active.current !== controller || controller.signal.aborted) return;
      setState({ status: 'error', error: error.message });
    }
  }, [resource]);

  useEffect(() => {
    void reload();
    return () => active.current?.abort();
  }, [reload]);

  function save(record) {
    const key = record.codigo ?? record.id;
    setRecords((previous) => [...previous.filter((item) => (item.codigo ?? item.id) !== key), record]);
  }

  function remove(code) {
    setRecords((previous) => previous.filter((item) => (item.codigo ?? item.id) !== code));
  }

  return { records, ...state, reload, save, remove };
}
