import { LegalPageShell } from '@/components/legal/LegalPageShell';
import Link from 'next/link';

export function AccountDeletionContent({ embedded = false }: { embedded?: boolean } = {}) {
  return (
    <LegalPageShell
      eyebrow="Collexionis Account Deletion"
      title="Solicitud de Eliminación de Cuenta"
      updatedAt="1 de abril de 2026"
      embedded={embedded}
    >
      <section>
        <p>
          Puedes solicitar la eliminación de tu cuenta de Collexionis y de los datos personales
          asociados en cualquier momento. Este proceso cumple con la{' '}
          <strong>Ley 1581 de 2012</strong> (Colombia — habeas data, derechos ARCO) y con el{' '}
          <strong>Reglamento General de Protección de Datos (RGPD)</strong> de la Unión Europea,
          incluyendo el artículo 17 (derecho al olvido). También cumple con los requisitos de
          eliminación de datos de Google Play Store y Apple App Store.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Cómo solicitar la eliminación</h2>
        <p className="mb-3">
          Puedes hacerlo por cualquiera de estas vías:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Desde la app o la plataforma web:</strong> cuando la función esté disponible
            en tu configuración de cuenta, podrás iniciar la solicitud directamente desde el panel
            de usuario.
          </li>
          <li>
            <strong>Por correo electrónico:</strong> envía un correo desde la dirección asociada
            a tu cuenta a{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href="mailto:collexionis@outlook.com?subject=Solicitud%20de%20eliminación%20de%20cuenta"
            >
              collexionis@outlook.com
            </a>
            {' '}con el asunto <em>"Solicitud de eliminación de cuenta"</em> e indicando tu
            nombre de usuario. Si escribes desde una dirección distinta, incluye el correo
            registrado en tu cuenta para que podamos verificar la titularidad.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Plazo de respuesta</h2>
        <p>
          Procesaremos tu solicitud en un plazo máximo de <strong>15 días hábiles</strong> contados
          desde la recepción, conforme a lo establecido en el artículo 14 de la Ley 1581 de 2012.
          Para usuarios en el Espacio Económico Europeo, el plazo máximo es de <strong>30 días
          naturales</strong> según el RGPD. Recibirás confirmación por correo electrónico una vez
          completado el proceso.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">3. Qué datos se eliminan</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Datos de autenticación: cuenta, email y credenciales.</li>
          <li>Datos de perfil público: nombre, avatar, descripción y preferencias.</li>
          <li>Datos de contenido: colecciones, ítems y publicaciones que hayas creado.</li>
          <li>Historial de actividad asociado directamente a tu cuenta.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">4. Qué datos pueden conservarse temporalmente</h2>
        <p>
          En ciertos casos, podemos conservar datos de forma mínima y por el período estrictamente
          necesario cuando exista:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Obligación legal:</strong> registros de auditoría, trazabilidad de transacciones
            u otros datos exigidos por ley (p. ej., registros contables o fiscales durante el
            período legal aplicable).
          </li>
          <li>
            <strong>Prevención de fraude o seguridad:</strong> registros mínimos para identificar
            y prevenir conductas abusivas o fraudulentas.
          </li>
          <li>
            <strong>Disputas activas:</strong> datos relevantes para la resolución de una
            reclamación o procedimiento en curso.
          </li>
        </ul>
        <p className="mt-2">
          En todos los casos, los datos conservados serán los mínimos necesarios y se eliminarán
          cuando cese la obligación que justifica su retención.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">5. Otros derechos ARCO</h2>
        <p>
          Además de la eliminación, tienes derecho a{' '}
          <strong>Acceder, Rectificar y Oponerte</strong> al tratamiento de tus datos (derechos
          ARCO bajo la Ley 1581/2012). También tienes derecho a la portabilidad y restricción del
          tratamiento bajo el RGPD. Para ejercer cualquiera de estos derechos, escríbenos al
          correo indicado indicando el tipo de solicitud. Para más información, consulta nuestra{' '}
          <Link className="font-medium text-accent underline underline-offset-4" href="/legal/privacy">
            Política de Privacidad
          </Link>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
