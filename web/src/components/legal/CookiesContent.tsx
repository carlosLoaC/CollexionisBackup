import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_OPERATOR, LEGAL_VERSIONS } from '@/lib/legal-versions';
import Link from 'next/link';

export function CookiesContent({ embedded = false }: { embedded?: boolean } = {}) {
  const doc = LEGAL_VERSIONS.COOKIES;
  return (
    <LegalPageShell
      eyebrow="Collexionis Cookies"
      title={doc.title.es}
      updatedAt={doc.humanDate.es}
      embedded={embedded}
    >
      <section>
        <p>
          Esta Política de Cookies describe cómo Collexionis utiliza cookies y tecnologías
          similares (almacenamiento local, identificadores de dispositivo, SDKs de analítica)
          cuando navegas por la web o interactúas con la aplicación. Forma parte integral de la{' '}
          <Link href="/legal/privacy" className="font-medium text-accent underline underline-offset-4">
            Política de Privacidad
          </Link>
          . Cumple con la <strong>Directiva 2002/58/CE (ePrivacy)</strong> y el{' '}
          <strong>RGPD</strong> en la Unión Europea y el Reino Unido, con la <strong>LGPD</strong>
          {' '}en Brasil, con la <strong>CCPA/CPRA</strong> en California y con la{' '}
          <strong>Ley 1581 de 2012</strong> en Colombia.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Qué son las cookies</h2>
        <p>
          Las cookies son pequeños archivos de texto que un sitio o app guarda en tu dispositivo
          para recordar información entre visitas. Tecnologías equivalentes como{' '}
          <em>localStorage</em>, <em>sessionStorage</em>, <em>IndexedDB</em>, <em>pixels</em> y
          <em> SDKs móviles</em> cumplen funciones similares y se rigen por esta misma política.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Categorías que utilizamos</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border/60">
                <th className="py-2 pr-4 font-semibold">Categoría</th>
                <th className="py-2 pr-4 font-semibold">Finalidad</th>
                <th className="py-2 pr-4 font-semibold">Base</th>
                <th className="py-2 font-semibold">Conservación</th>
              </tr>
            </thead>
            <tbody className="align-top">
              <tr className="border-b border-border/40">
                <td className="py-3 pr-4"><strong>Estrictamente necesarias</strong></td>
                <td className="py-3 pr-4">Sesión de autenticación, protección CSRF, balanceo de carga, preferencia de idioma, recordar consentimiento de cookies.</td>
                <td className="py-3 pr-4">Interés legítimo / ejecución del contrato. No requieren consentimiento.</td>
                <td className="py-3">Sesión o hasta 12 meses.</td>
              </tr>
              <tr className="border-b border-border/40">
                <td className="py-3 pr-4"><strong>Funcionales</strong></td>
                <td className="py-3 pr-4">Recordar ajustes de interfaz, tema oscuro/claro, último filtro de catálogo, preferencias no esenciales.</td>
                <td className="py-3 pr-4">Consentimiento (salvo que se activen por acción explícita del usuario).</td>
                <td className="py-3">Hasta 12 meses.</td>
              </tr>
              <tr className="border-b border-border/40">
                <td className="py-3 pr-4"><strong>Analíticas</strong></td>
                <td className="py-3 pr-4">Métricas agregadas de uso, rendimiento, errores, embudos de conversión. Usamos identificadores seudonimizados siempre que es posible.</td>
                <td className="py-3 pr-4">Consentimiento en UE/UK/LATAM; opt-out en jurisdicciones que lo permiten.</td>
                <td className="py-3">Hasta 24 meses.</td>
              </tr>
              <tr>
                <td className="py-3 pr-4"><strong>Marketing / publicitarias</strong></td>
                <td className="py-3 pr-4">Atribución de campañas, remarketing, medición de instalaciones. Actualmente <em>no</em> compartimos datos con redes publicitarias terceras; si esto cambia, requeriremos consentimiento explícito.</td>
                <td className="py-3 pr-4">Consentimiento explícito.</td>
                <td className="py-3">Hasta 13 meses.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">3. Terceros</h2>
        <p>
          Para el despliegue de la plataforma utilizamos proveedores que pueden instalar
          identificadores técnicos (por ejemplo, Vercel para hosting web, Render para los
          servicios backend, proveedores de analítica y monitorización de errores). Estos
          proveedores están sujetos a contratos de tratamiento de datos (DPA) y, cuando haya
          transferencia internacional, a cláusulas contractuales tipo (SCCs) de la Comisión
          Europea. El detalle y la lista actualizada de subencargados se describe en la{' '}
          <Link href="/legal/privacy" className="font-medium text-accent underline underline-offset-4">
            Política de Privacidad
          </Link>
          .
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">4. Tu control</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Banner de consentimiento:</strong> en la primera visita desde jurisdicciones
            que lo requieren, mostramos un banner donde puedes aceptar todas las categorías,
            rechazarlas o personalizar tu elección. Puedes cambiar tu preferencia en cualquier
            momento desde el pie de página (enlace "Preferencias de cookies") o escribiendo a{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href={`mailto:${LEGAL_OPERATOR.contact.privacy}`}
            >
              {LEGAL_OPERATOR.contact.privacy}
            </a>
            .
          </li>
          <li>
            <strong>Controles del navegador:</strong> puedes bloquear o eliminar cookies desde
            la configuración de tu navegador (Chrome, Safari, Firefox, Edge). Ten en cuenta que
            deshabilitar cookies estrictamente necesarias puede impedir el funcionamiento
            correcto de la plataforma.
          </li>
          <li>
            <strong>Dispositivos móviles:</strong> puedes reiniciar el identificador de
            publicidad (Advertising ID en Android, IDFA en iOS) o limitar su seguimiento desde
            los ajustes del sistema operativo.
          </li>
          <li>
            <strong>Global Privacy Control (GPC):</strong> honramos la señal GPC en las
            jurisdicciones donde la ley la reconoce como ejercicio del derecho de opt-out.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">5. No Rastrear (Do Not Track) y se&ntilde;ales globales</h2>
        <p>
          No existe un est&aacute;ndar uniforme para interpretar la se&ntilde;al{' '}
          <strong>Do Not Track (DNT)</strong> de los navegadores. En jurisdicciones del EEE y
          Reino Unido, donde la cabecera DNT se interpreta como <em>ausencia de consentimiento</em>{' '}
          conforme a la Directiva ePrivacy, la respetamos como tal y no activamos cookies no
          esenciales. En el resto de jurisdicciones honramos la se&ntilde;al{' '}
          <strong>Global Privacy Control (GPC)</strong> donde la ley la reconoce como ejercicio
          v&aacute;lido del derecho de opt-out (por ejemplo, California bajo CCPA/CPRA).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">6. Menores</h2>
        <p>
          No dirigimos cookies de marketing ni publicidad dirigida a menores de edad.
          Aplicamos la edad mínima de 16 años descrita en los{' '}
          <Link href="/legal/terms" className="font-medium text-accent underline underline-offset-4">
            Términos y Condiciones
          </Link>
          .
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">7. Cambios a esta política</h2>
        <p>
          Si actualizamos esta Política de Cookies de manera material (por ejemplo,
          incorporando un nuevo proveedor o una nueva categoría), publicaremos la nueva versión
          con su fecha de entrada en vigor y solicitaremos nuevamente tu consentimiento cuando
          la ley lo requiera.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">8. Contacto</h2>
        <p>
          Consultas de privacidad:{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.privacy}`}
          >
            {LEGAL_OPERATOR.contact.privacy}
          </a>
          {' · '}
          Canal alternativo:{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.fallback}`}
          >
            {LEGAL_OPERATOR.contact.fallback}
          </a>
        </p>
      </section>
    </LegalPageShell>
  );
}
