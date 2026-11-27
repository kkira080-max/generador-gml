import { useRef, useState } from 'react';
import { UploadCloud, Loader2 } from 'lucide-react';
import './MapFileDrop.css';

export default function MapFileDrop({ children, onFiles }) {
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const depth = useRef(0);
  const processing = useRef(false);
  const isFileDrag = event => Array.from(event.dataTransfer.types).includes('Files');
  const reset = () => { depth.current = 0; setActive(false); };
  return <div className="map-container map-file-drop"
    onDragEnter={event => {
      if (!isFileDrag(event)) return;
      event.preventDefault(); event.stopPropagation();
      depth.current += 1; setActive(true);
    }}
    onDragOver={event => {
      if (!isFileDrag(event)) return;
      event.preventDefault(); event.stopPropagation();
      event.dataTransfer.dropEffect = processing.current ? 'none' : 'copy';
    }}
    onDragLeave={event => {
      event.preventDefault();
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setActive(false);
    }}
    onDrop={async event => {
      if (!isFileDrag(event)) return;
      event.preventDefault(); event.stopPropagation(); reset();
      const files = Array.from(event.dataTransfer.files);
      if (!files.length || processing.current) return;
      processing.current = true; setBusy(true);
      try {
        // Let the browser paint the loading state before parsing the files.
        await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
        await onFiles(files);
      } finally { processing.current = false; setBusy(false); }
    }}>
    {children}
    {(active || busy) && <div className="map-file-drop-overlay" role="status" aria-live="polite">
      <div className="map-file-drop-message">
        {busy ? <Loader2 className="map-file-drop-spinner" size={44}/> : <UploadCloud size={44}/>}
        <strong>{busy ? 'Cargando ficheros…' : 'Suelta tus ficheros sobre el mapa'}</strong>
        <span>{busy ? 'Preparando las geometrías' : 'Puedes añadir uno o varios archivos .gml o .dxf'}</span>
      </div>
    </div>}
  </div>;
}
