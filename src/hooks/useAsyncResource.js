import { useCallback, useEffect, useState } from "react";

export function useAsyncResource(loader) {
  const [data, setData] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const result = await loader();
      setData(result);
      setStatus("ready");
    } catch (loadError) {
      setError(loadError.message || "加载失败");
      setStatus("error");
    }
  }, [loader]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, status, error, reload };
}
