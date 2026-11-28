"use client";

import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

export function StudentIdBarcode({ value }: { value: string }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        width: 1.25,
        height: 26,
        displayValue: true,
        font: "Arial",
        fontSize: 7,
        textMargin: 1,
        margin: 0,
        lineColor: "#111827",
        background: "#ffffff",
      });
    } catch {
      svgRef.current.replaceChildren();
    }
  }, [value]);

  return <svg ref={svgRef} className="student-id-barcode" role="img" aria-label={`Barcode for student ID ${value}`} />;
}
