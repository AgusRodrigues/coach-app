import { createClient } from '@/utils/supabase/server'
import { saveSessionToDb } from '@/lib/session-save'

// Recibe el guardado de una sesion. Es una ruta propia (y no una accion de formulario) a
// proposito: el telefono manda el pedido y sigue navegando, y el guardado no depende de la
// pantalla en la que estes.
//
// La sesion la exige el proxy (esta ruta no es publica) y, ademas, la base de datos aplica sus
// reglas de seguridad por usuario (RLS) en cada consulta.

const json = (body: unknown, status = 200) => Response.json(body, { status })

// Defensa contra pedidos que vengan de otro sitio: solo se aceptan los de esta misma app.
function isSameSite(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite) return fetchSite === 'same-origin'

  // Navegadores sin esa cabecera: se compara el origen con el host
  const origin = request.headers.get('origin')
  if (!origin) return true
  const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')]
  try {
    return hosts.includes(new URL(origin).host)
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  if (!isSameSite(request)) {
    return json({ ok: false, error: 'Pedido no permitido.' }, 403)
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return json({ ok: false, error: 'Los datos de la sesión no son válidos.' }, 400)
  }

  try {
    const supabase = await createClient()
    return json(await saveSessionToDb(supabase, formData))
  } catch {
    return json(
      { ok: false, error: 'No se pudo guardar la sesión. Probá de nuevo en unos minutos.' },
      500
    )
  }
}
