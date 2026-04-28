import { LegalPageShell } from '@/components/legal/LegalPageShell';
import Link from 'next/link';

export function PrivacyPolicyContent({ embedded = false }: { embedded?: boolean } = {}) {
  return (
    <LegalPageShell
      eyebrow="Collexionis Privacy Policy"
      title="Política de Privacidad"
      updatedAt="1 de abril de 2026"
      embedded={embedded}
    >
      <section>
        <p>
          Esta Política de Privacidad describe cómo Collexionis recopila, utiliza, almacena,
          protege y elimina los datos personales de los usuarios de su aplicación móvil, su
          plataforma web y los servicios relacionados. Esta política cumple con la{' '}
          <strong>Ley 1581 de 2012</strong> (Colombia — habeas data y protección de datos
          personales), su Decreto Reglamentario 1377 de 2013, el{' '}
          <strong>Reglamento General de Protección de Datos (RGPD / GDPR)</strong> de la Unión
          Europea, y las políticas de datos de Google Play Store y Apple App Store.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Responsable del tratamiento y contacto</h2>
        <p>
          <strong>Responsable:</strong> Collexionis.{' '}
          <strong>Punto de contacto:</strong>{' '}
          <a className="font-medium text-accent underline underline-offset-4" href="mailto:collexionis@outlook.com">
            collexionis@outlook.com
          </a>
          . Para solicitudes formales en virtud de la Ley 1581/2012 (derechos ARCO) o del RGPD
          (Arts. 15–22), escribe a esta dirección indicando en el asunto el tipo de solicitud.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Datos que recopilamos</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Datos de cuenta y autenticación:</strong> dirección de correo electrónico,
            nombre de usuario, contraseña (almacenada de forma cifrada por el proveedor de
            autenticación), y metadatos de sesión.
          </li>
          <li>
            <strong>Datos de perfil:</strong> nombre público, avatar, preferencias de idioma y
            tema, descripción de perfil y datos de reputación dentro de la plataforma.
          </li>
          <li>
            <strong>Datos de contenido:</strong> colecciones, ítems, fotografías, descripciones,
            transacciones, ofertas de intercambio, votos, sugerencias de wiki y publicaciones
            creadas dentro del servicio.
          </li>
          <li>
            <strong>Datos de comunicación:</strong> mensajes de soporte, PQRS y correspondencia
            enviada a través de los canales de atención de Collexionis.
          </li>
          <li>
            <strong>Datos técnicos y operativos:</strong> dirección IP, tipo de dispositivo y del
            sistema operativo, identificadores de sesión, logs de acceso, eventos de error y
            diagnóstico, y registros de auditoría de seguridad.
          </li>
          <li>
            <strong>Datos de uso:</strong> funciones utilizadas, flujos de navegación y métricas
            de rendimiento agregadas, siempre que sean necesarias para operar y mejorar el
            servicio.
          </li>
        </ul>
        <p className="mt-2 text-sm text-muted-foreground">
          No recopilamos deliberadamente datos de personas menores de 13 años. Si detectas que un
          menor ha proporcionado datos sin autorización, contáctanos para proceder a su eliminación.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">3. Base legal del tratamiento</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Ejecución del contrato / prestación del servicio:</strong> el tratamiento
            necesario para crear tu cuenta, autenticarte, operar el inventario y habilitar las
            funciones de la plataforma.
          </li>
          <li>
            <strong>Interés legítimo:</strong> prevención de fraude, seguridad del sistema,
            diagnóstico de errores y mejora de la estabilidad operativa.
          </li>
          <li>
            <strong>Consentimiento:</strong> comunicaciones opcionales, notificaciones de
            marketing y funciones que requieran un consentimiento adicional explícito. Puedes
            retirar tu consentimiento en cualquier momento.
          </li>
          <li>
            <strong>Cumplimiento legal:</strong> cuando el tratamiento sea necesario para
            satisfacer una obligación legal o regulatoria aplicable.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">4. Cómo usamos los datos</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Crear y administrar cuentas, autenticación, sesiones y recuperación de acceso.</li>
          <li>Operar el inventario, la reputación, el sistema de intercambio, el wiki y los flujos colaborativos.</li>
          <li>Prevenir fraude, abuso y accesos no autorizados.</li>
          <li>Mejorar la estabilidad, el rendimiento, la seguridad y el soporte técnico del producto.</li>
          <li>Enviar comunicaciones transaccionales (verificación de cuenta, recuperación de contraseña, actividad relevante en la plataforma).</li>
          <li>Cumplir obligaciones legales, regulatorias y contractuales aplicables.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">5. Con quién compartimos los datos</h2>
        <p>Solo compartimos datos cuando es estrictamente necesario:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Proveedores de infraestructura:</strong> almacenamiento en la nube, autenticación, base de datos, monitoreo y entrega de correos electrónicos transaccionales (Brevo / Sendinblue).</li>
          <li><strong>Render.com:</strong> plataforma de despliegue de servicios de backend.</li>
          <li><strong>Vercel:</strong> plataforma de despliegue del frontend web.</li>
          <li><strong>Autoridades legales:</strong> únicamente cuando exista una obligación legal válida, orden judicial o necesidad legítima de seguridad que lo requiera.</li>
        </ul>
        <p className="mt-2">
          <strong>No vendemos datos personales a terceros.</strong> No usamos los datos para
          publicidad comportamental dirigida por terceros sin tu consentimiento explícito.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">6. Transferencias internacionales</h2>
        <p>
          Algunos de nuestros proveedores operan fuera de Colombia y del Espacio Económico Europeo
          (EEE). En esos casos, tomamos medidas para garantizar que los datos se traten con un
          nivel de protección adecuado, incluyendo el uso de proveedores con certificaciones o
          marcos de cumplimiento reconocidos (como las Cláusulas Contractuales Tipo de la
          Comisión Europea o marcos equivalentes).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">7. Cookies y tecnologías similares</h2>
        <p>
          La plataforma web puede usar cookies de sesión estrictamente necesarias para mantener tu
          autenticación. No usamos cookies de seguimiento de terceros para publicidad sin
          consentimiento previo. La app móvil puede usar identificadores de dispositivo con fines
          de autenticación y diagnóstico operativo.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">8. Seguridad</h2>
        <p>
          Protegemos los datos mediante transporte HTTPS cifrado, controles de acceso basados en
          roles, separación de servicios, almacenamiento cifrado de credenciales, cookies de
          sesión seguras (HttpOnly, Secure), validaciones de backend, monitoreo operativo continuo
          y auditoría de eventos de seguridad. Ningún sistema es 100 % infalible; en caso de
          incidente, notificaremos conforme a las obligaciones legales aplicables.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">9. Retención y eliminación</h2>
        <p>
          Conservamos los datos el tiempo necesario para prestar el servicio, resolver disputas,
          cumplir obligaciones legales y prevenir fraude. Cuando solicitas la eliminación de tu
          cuenta, eliminamos o anonimizamos los datos aplicables en un plazo máximo de{' '}
          <strong>30 días hábiles</strong>, salvo los que deban conservarse por razón legal,
          de seguridad o de prevención de fraude. Consulta el proceso completo en{' '}
          <Link className="font-medium text-accent underline underline-offset-4" href="/legal/account-deletion">
            Solicitud de Eliminación de Cuenta
          </Link>
          .
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">10. Tus derechos (ARCO y RGPD)</h2>
        <p>Conforme a la Ley 1581 de 2012 (Colombia) y al RGPD (UE), tienes derecho a:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Acceso (A):</strong> conocer qué datos personales tuyos tenemos y cómo los usamos.</li>
          <li><strong>Rectificación (R):</strong> corregir datos inexactos o incompletos.</li>
          <li><strong>Cancelación / Supresión (C):</strong> solicitar la eliminación de tus datos cuando ya no sean necesarios para el fin para el que fueron recopilados.</li>
          <li><strong>Oposición (O):</strong> oponerte al tratamiento de tus datos en determinadas circunstancias.</li>
          <li><strong>Portabilidad (RGPD):</strong> recibir tus datos en formato estructurado y de uso común.</li>
          <li><strong>Restricción del tratamiento (RGPD):</strong> solicitar que limitemos el tratamiento en determinadas circunstancias.</li>
          <li><strong>Retirada del consentimiento:</strong> si el tratamiento se basa en tu consentimiento, puedes retirarlo en cualquier momento sin que ello afecte a la licitud del tratamiento anterior.</li>
        </ul>
        <p className="mt-2">
          Para ejercer estos derechos, escribe a{' '}
          <a className="font-medium text-accent underline underline-offset-4" href="mailto:collexionis@outlook.com">
            collexionis@outlook.com
          </a>{' '}
          desde el correo electrónico asociado a tu cuenta. Responderemos en el plazo establecido
          por la normativa aplicable (máximo <strong>15 días hábiles</strong> bajo la Ley
          1581/2012; máximo <strong>30 días</strong> bajo el RGPD).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">11. Menores de edad</h2>
        <p>
          Collexionis no está dirigido a personas menores de 13 años. No recopilamos datos de
          menores de 13 años de forma deliberada. Si eres menor de 18 años, debes contar con
          el consentimiento de tu padre, madre o tutor legal para registrarte. Si un representante
          legal desea ejercer derechos en nombre de un menor, puede contactarnos al correo indicado.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">12. Cambios a esta política</h2>
        <p>
          Podemos actualizar esta política para reflejar cambios en el producto, en la normativa
          aplicable o en nuestros proveedores. La versión vigente siempre será la publicada en
          esta URL con la fecha de última actualización indicada.
        </p>
      </section>
    </LegalPageShell>
  );
}
