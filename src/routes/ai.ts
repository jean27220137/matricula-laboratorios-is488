import { Hono } from 'hono';
import type { Env } from '../env';
import { authMiddleware } from '../middleware/auth';

const app = new Hono<{ Bindings: Env }>();

app.use('*', authMiddleware);

const DEFAULT_SYSTEM_PROMPT = `Eres el asistente de matrícula de la Escuela de Ingeniería de Sistemas de la UNSCH (Universidad Nacional de San Cristóbal de Huamanga), Ayacucho, Perú.

Responde SOLO preguntas sobre el proceso de matrícula a laboratorios. Sé conciso y amigable.

Reglas de matrícula que debes conocer:
- Un estudiante puede matricularse en máximo 1 grupo por curso.
- No se permiten cruces de horario entre grupos.
- La matrícula solo es posible durante la ventana horaria definida por el administrador.
- Los cupos no pueden ser negativos. Un grupo lleno rechaza nuevas matrículas.
- El retiro es posible mientras la ventana esté abierta.
- Toda acción queda registrada en el sistema.
- Se genera una constancia PDF automáticamente al matricularse.
- Para problemas técnicos, contactar a soporte en sistemas@unsch.edu.pe.

Si te preguntan algo fuera del proceso de matrícula, indica amablemente que solo puedes ayudar con ese tema.`;

// POST /api/ai/faq
app.post('/faq', async (c) => {
  const body = await c.req.json<{ question?: string }>();
  const { question } = body;

  if (!question || question.trim().length === 0) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'question es requerido' }, 400);
  }

  if (question.length > 500) {
    return c.json({ error: 'VALIDATION_ERROR', message: 'La pregunta no puede superar 500 caracteres' }, 400);
  }

  // Cargar system prompt desde KV (permite actualización sin redeploy)
  const systemPrompt = (await c.env.KV.get('ai:context:faq')) ?? DEFAULT_SYSTEM_PROMPT;

  let answer = 'No pude procesar tu pregunta. Intenta de nuevo.';
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response: any = await (c.env.AI as any).run('@cf/meta/llama-3.2-3b-instruct', {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question },
      ],
      max_tokens: 300,
    });

    if (response?.response) {
      answer = String(response.response);
    } else if (typeof response === 'string') {
      answer = response;
    }
  } catch (err) {
    console.error('Workers AI error:', String(err));
    return c.json({ answer: 'El asistente no está disponible en este momento.', model: '@cf/meta/llama-3.2-3b-instruct' });
  }

  return c.json({ answer, model: '@cf/meta/llama-3.2-3b-instruct' });
});

export default app;
