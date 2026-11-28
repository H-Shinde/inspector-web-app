import { useEffect, useRef } from 'react';
import terms from '../inspectorTerms.json';

export default function InspectorTerms({ onClose }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} className="ps__terms-dialog" aria-labelledby="inspector-terms-title" onCancel={onClose}>
    <header><h2 id="inspector-terms-title">Inspector Terms &amp; Conditions</h2><button type="button" onClick={onClose} aria-label="Close terms and conditions">Close</button></header>
    <p style={{ margin: 0, padding: "8px 16px", fontSize: 12, color: "#5b6b7b" }}>Scroll below to read the full agreement.</p>
    <article tabIndex={0} aria-label="Inspector agreement text">
      {terms.paragraphs.map((text, index) => /^(\d+\. |Purpose and Acceptance$|ELECTRONIC ACCEPTANCE$)/.test(text)
        ? <h3 key={index}>{text}</h3> : <p key={index}>{text}</p>)}
    </article>
    <footer><a href="/terms/inspection-terms-and-conditions.docx" download>Download original document</a><button type="button" onClick={onClose}>Back to registration</button></footer>
  </dialog>;
}
