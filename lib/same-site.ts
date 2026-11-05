// Defensa contra pedidos que vengan de otro sitio: las rutas que guardan datos solo aceptan
// los que vienen de esta misma app.
//
// Se usa en las rutas /api/sesion y /api/checkin. La sesion de la cuenta se exige aparte (en el
// proxy) y la base de datos aplica sus reglas por usuario (RLS) en cada consulta; esto agrega
// una barrera mas contra pedidos falsificados desde otro sitio.
export function isSameSite(request: Request): boolean {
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
