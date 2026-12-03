/** RF-06.9 y RF-09: Exportación Profesional de Reportes a PDF Estructurado y PNG (Emiliano) */
import React, { useState } from 'react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { FileText, Image as ImageIcon, Loader2 } from 'lucide-react';
import { InterpolationSurfaceResponse } from '../../types/api';

interface Props {
  targetElementId: string;
  reportTitle: string;
  surfaceData: InterpolationSurfaceResponse | null;
  generatedBy?: string;
}

export const PdfExporter: React.FC<Props> = ({
  targetElementId,
  reportTitle,
  surfaceData,
  generatedBy,
}) => {
  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null);

  const captureElement = async () => {
    const element = document.getElementById(targetElementId);
    if (!element) throw new Error('Vista no disponible en esta pestaña. Abre Mapa 2D y 3D primero.');
    return html2canvas(element, {
      useCORS: true,
      scale: 2,
      backgroundColor: '#020617',
    });
  };

  const exportToPng = async () => {
    try {
      setExporting('png');
      const canvas = await captureElement();
      const link = document.createElement('a');
      link.download = `${reportTitle.replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo exportar PNG');
    } finally {
      setExporting(null);
    }
  };

  const exportToPdf = async () => {
    try {
      setExporting('pdf');
      const canvas = await captureElement();
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('landscape', 'mm', 'a4');
      const pageW = pdf.internal.pageSize.getWidth();
      const nowStr = new Date().toLocaleString('es-MX');

      // Encabezado ejecutivo
      pdf.setFillColor(15, 23, 42);
      pdf.rect(0, 0, pageW, 24, 'F');
      pdf.setTextColor(248, 250, 252);
      pdf.setFontSize(14);
      pdf.setFont('helvetica', 'bold');
      pdf.text('Sistema de Monitoreo de Contaminación del Aire — Reporte Técnico', 12, 10);
      pdf.setFontSize(9);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(148, 163, 184);
      pdf.text(
        `Fecha: ${nowStr}   |   Contaminante: ${surfaceData?.pollutant || 'N/A'}   |   Método: ${
          surfaceData?.method.toUpperCase() || 'N/A'
        }   |   Generado por: ${generatedBy || 'Usuario'}`,
        12,
        18
      );

      // KPIs de Cálculo Multivariable
      if (surfaceData) {
        const kpis = [
          {
            label: 'Máximo Global C(x,y)',
            value: `${surfaceData.critical_analysis.max_value} ${surfaceData.unit}`,
          },
          {
            label: 'Promedio Integral (∬ C dA / A)',
            value: `${surfaceData.critical_analysis.spatial_mean_integral} ${surfaceData.unit}`,
          },
          {
            label: 'Gradiente Máximo ||∇C||',
            value: `${surfaceData.critical_analysis.max_gradient_magnitude}`,
          },
          {
            label: 'Punto Crítico (Lat, Lon)',
            value: `(${surfaceData.critical_analysis.hotspot_lat}, ${surfaceData.critical_analysis.hotspot_lon})`,
          },
        ];

        kpis.forEach((k, idx) => {
          const x = 12 + idx * 69;
          pdf.setFillColor(241, 245, 249);
          pdf.roundedRect(x, 28, 65, 16, 2, 2, 'F');
          pdf.setTextColor(71, 85, 105);
          pdf.setFontSize(7.5);
          pdf.text(k.label, x + 3, 34);
          pdf.setTextColor(15, 23, 42);
          pdf.setFontSize(10.5);
          pdf.setFont('helvetica', 'bold');
          pdf.text(k.value, x + 3, 41);
          pdf.setFont('helvetica', 'normal');
        });
      }

      // Captura visual 2D + 3D
      const imgProps = pdf.getImageProperties(imgData);
      const maxImgW = pageW - 24;
      const maxImgH = 148;
      const ratio = Math.min(maxImgW / imgProps.width, maxImgH / imgProps.height);
      const renderW = imgProps.width * ratio;
      const renderH = imgProps.height * ratio;
      pdf.addImage(imgData, 'PNG', 12, 48, renderW, renderH);

      // Página 2: Tabla de mediciones reales por estación
      if (surfaceData && surfaceData.measured_stations.length > 0) {
        pdf.addPage();
        pdf.setFillColor(15, 23, 42);
        pdf.rect(0, 0, pageW, 18, 'F');
        pdf.setTextColor(248, 250, 252);
        pdf.setFontSize(12);
        pdf.setFont('helvetica', 'bold');
        pdf.text(
          `Detalle de Estaciones con Medición Real (${surfaceData.pollutant} — ${surfaceData.unit})`,
          12,
          12
        );

        let y = 28;
        pdf.setFillColor(226, 232, 240);
        pdf.rect(12, y - 5, pageW - 24, 8, 'F');
        pdf.setTextColor(15, 23, 42);
        pdf.setFontSize(9);
        pdf.text('Código', 15, y);
        pdf.text('Estación', 40, y);
        pdf.text('Latitud', 125, y);
        pdf.text('Longitud', 160, y);
        pdf.text('Elevación (m.s.n.m.)', 195, y);
        pdf.text(`Medición Real (${surfaceData.unit})`, 242, y);

        pdf.setFont('helvetica', 'normal');
        y += 9;
        const sorted = [...surfaceData.measured_stations].sort(
          (a, b) => b.measured_value - a.measured_value
        );
        sorted.forEach((st) => {
          if (y > 192) {
            pdf.addPage();
            y = 22;
          }
          pdf.setTextColor(30, 41, 59);
          pdf.text(st.code, 15, y);
          pdf.text(st.name, 40, y);
          pdf.text(st.latitude.toFixed(4), 125, y);
          pdf.text(st.longitude.toFixed(4), 160, y);
          pdf.text(`${st.elevation_msnm}`, 195, y);
          pdf.setFont('helvetica', 'bold');
          pdf.text(`${st.measured_value}`, 242, y);
          pdf.setFont('helvetica', 'normal');
          pdf.setDrawColor(226, 232, 240);
          pdf.line(12, y + 2.5, pageW - 12, y + 2.5);
          y += 8;
        });

        pdf.setFontSize(8);
        pdf.setTextColor(100, 116, 139);
        pdf.text(
          'Nota metodológica (RF-06): Los valores tabulados corresponden a mediciones reales en estación. La superficie continua y el punto crítico provienen de interpolación espacial.',
          12,
          202
        );
      }

      pdf.save(`${reportTitle.replace(/\s+/g, '_')}.pdf`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo generar el PDF');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={exportToPdf}
        disabled={exporting !== null}
        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition"
      >
        {exporting === 'pdf' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <FileText className="w-3.5 h-3.5" />
        )}
        PDF
      </button>
      <button
        type="button"
        onClick={exportToPng}
        disabled={exporting !== null}
        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-slate-700 text-xs font-medium flex items-center gap-1.5 transition"
        title="Exportar vista 2D/3D como imagen PNG"
      >
        {exporting === 'png' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <ImageIcon className="w-3.5 h-3.5" />
        )}
        PNG
      </button>
    </div>
  );
};
