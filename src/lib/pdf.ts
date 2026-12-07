import type { R2Bucket } from '@cloudflare/workers-types';

export interface PdfData {
  enrollmentId: number;
  studentName: string;
  studentCode: string;
  courseName: string;
  courseCode: string;
  groupName: string;
  scheduleDay: string;
  scheduleStart: string;
  scheduleEnd: string;
  room: string;
  enrolledAt: string;
}

// Genera un PDF mínimo en formato SVG-embebido.
// Workers no dispone de pdfkit/puppeteer; usamos un PDF válido generado
// manualmente (estructura PDF 1.4 minimalista).
export function buildPdfBytes(data: PdfData): Uint8Array {
  const date = new Date(data.enrolledAt).toLocaleString('es-PE', { timeZone: 'America/Lima' });

  const content = `
%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 500>>
stream
BT
/F1 18 Tf
50 790 Td
(CONSTANCIA DE MATRÍCULA) Tj
/F1 12 Tf
0 -40 Td
(Universidad Nacional de San Cristóbal de Huamanga) Tj
0 -20 Td
(Escuela de Ingeniería de Sistemas) Tj
0 -40 Td
(Estudiante: ${data.studentName} - ${data.studentCode}) Tj
0 -20 Td
(Curso: ${data.courseCode} - ${data.courseName}) Tj
0 -20 Td
(Grupo: ${data.groupName}) Tj
0 -20 Td
(Horario: ${data.scheduleDay} ${data.scheduleStart} - ${data.scheduleEnd}) Tj
0 -20 Td
(Aula: ${data.room}) Tj
0 -20 Td
(Fecha de matrícula: ${date}) Tj
0 -40 Td
(ID de matrícula: ${data.enrollmentId}) Tj
ET
endstream
endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
xref
0 6
0000000000 65535 f
trailer<</Size 6/Root 1 0 R>>
startxref
9
%%EOF`.trim();

  return new TextEncoder().encode(content);
}

export async function generateAndStorePdf(r2: R2Bucket, data: PdfData): Promise<void> {
  const bytes = buildPdfBytes(data);
  await r2.put(`certificates/${data.enrollmentId}.pdf`, bytes, {
    httpMetadata: { contentType: 'application/pdf' },
  });
}

export function buildCombinedPdfBytes(enrollments: PdfData[]): Uint8Array {
  const n = enrollments.length;
  if (n === 0) return new Uint8Array();

  const fontObjNum = 2 + 2 * n + 1;
  const pageKids = Array.from({ length: n }, (_, i) => `${3 + i} 0 R`).join(' ');

  const streams = enrollments.map(data => {
    const date = new Date(data.enrolledAt).toLocaleString('es-PE', { timeZone: 'America/Lima' });
    return `BT\n/F1 18 Tf\n50 790 Td\n(CONSTANCIA DE MATRICULA) Tj\n/F1 12 Tf\n0 -40 Td\n(Universidad Nacional de San Cristobal de Huamanga) Tj\n0 -20 Td\n(Escuela de Ingenieria de Sistemas) Tj\n0 -40 Td\n(Estudiante: ${data.studentName} - ${data.studentCode}) Tj\n0 -20 Td\n(Curso: ${data.courseCode} - ${data.courseName}) Tj\n0 -20 Td\n(Grupo: ${data.groupName}) Tj\n0 -20 Td\n(Horario: ${data.scheduleDay} ${data.scheduleStart} - ${data.scheduleEnd}) Tj\n0 -20 Td\n(Aula: ${data.room}) Tj\n0 -20 Td\n(Fecha: ${date}) Tj\n0 -40 Td\n(ID de matricula: ${data.enrollmentId}) Tj\nET`;
  });

  let pdf = `%PDF-1.4\n`;
  pdf += `1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n`;
  pdf += `2 0 obj<</Type/Pages/Kids[${pageKids}]/Count ${n}>>endobj\n`;

  for (let i = 0; i < n; i++) {
    const contentRef = 2 + n + 1 + i;
    pdf += `${3 + i} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents ${contentRef} 0 R/Resources<</Font<</F1 ${fontObjNum} 0 R>>>>>>endobj\n`;
  }

  for (let i = 0; i < n; i++) {
    pdf += `${2 + n + 1 + i} 0 obj<</Length ${streams[i].length}>>\nstream\n${streams[i]}\nendstream\nendobj\n`;
  }

  pdf += `${fontObjNum} 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n`;
  pdf += `xref\n0 ${fontObjNum + 1}\n` + `0000000000 65535 f\n`.repeat(fontObjNum + 1);
  pdf += `trailer<</Size ${fontObjNum + 1}/Root 1 0 R>>\nstartxref\n9\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export async function getPdfPresignedUrl(r2: R2Bucket, enrollmentId: number): Promise<string | null> {
  const obj = await r2.head(`certificates/${enrollmentId}.pdf`);
  if (!obj) return null;
  // R2 en Workers no tiene presigned URLs nativas vía SDK; devolvemos la ruta
  // relativa para que el Worker la sirva directamente.
  return `/api/certificate/${enrollmentId}/download`;
}
