import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, RotateCcw, Upload } from "lucide-react";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export function AvatarUploadField({
  value,
  onChange,
  seed,
  label = "头像",
  compact = false,
}) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const preview = value || buildDicebearAvatar(seed || "Mira");

  useEffect(() => {
    setError("");
  }, [value, seed]);

  function openPicker() {
    inputRef.current?.click();
  }

  function resetAvatar() {
    setError("");
    onChange?.("");
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("请选择图片文件");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("图片大小请控制在 2MB 内");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setError("");
      onChange?.(dataUrl);
    } catch {
      setError("图片读取失败，请重试");
    }
  }

  return (
    <div className={compact ? "avatar-upload-field compact" : "avatar-upload-field"}>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        hidden
      />

      {!compact ? (
        <div className="avatar-upload-preview">
          <img src={preview} alt={label} />
          <div>
            <strong>{label}</strong>
            <span>支持 JPG、PNG、WEBP，大小不超过 2MB</span>
          </div>
        </div>
      ) : null}

      <div className={compact ? "avatar-upload-actions inline" : "avatar-upload-actions"}>
        <button type="button" onClick={openPicker}>
          <Upload size={16} />
          上传头像
        </button>
        <button type="button" className="avatar-upload-secondary" onClick={resetAvatar}>
          <RotateCcw size={16} />
          使用默认头像
        </button>
      </div>

      {!compact ? (
        <label className="avatar-upload-dropzone" onClick={openPicker}>
          <ImagePlus size={18} />
          <span>从本地选择图片</span>
        </label>
      ) : null}

      {error ? <small className="avatar-upload-error">{error}</small> : null}
    </div>
  );
}

function buildDicebearAvatar(seed) {
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(seed)}&backgroundColor=b6e3f4,c0aede,ffd5dc`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
