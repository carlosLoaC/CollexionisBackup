import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_OPERATOR, LEGAL_VERSIONS } from '@/lib/legal-versions';
import Link from 'next/link';

export function DmcaContent({ embedded = false }: { embedded?: boolean } = {}) {
  const doc = LEGAL_VERSIONS.DMCA;
  return (
    <LegalPageShell
      eyebrow="Collexionis Intellectual Property"
      title={doc.title.es}
      updatedAt={doc.humanDate.es}
      embedded={embedded}
    >
      <section>
        <p>
          Collexionis respeta los derechos de propiedad intelectual de terceros y espera lo mismo
          de sus usuarios. Esta política describe el procedimiento para notificar contenidos que
          presuntamente infringen derechos de autor, marcas registradas u otros derechos de
          propiedad intelectual. Está alineada con la <strong>Digital Millennium Copyright Act
          (DMCA), 17 U.S.C. § 512</strong>, con la <strong>Directiva (UE) 2019/790</strong> sobre
          derechos de autor en el mercado único digital, y con la <strong>Ley 23 de 1982</strong>
          {' '}de Colombia sobre derechos de autor.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">1. Quién puede presentar una notificación</h2>
        <p>
          Puede presentar una notificación de retirada el titular de los derechos o una persona
          debidamente autorizada para actuar en su nombre (por ejemplo, un representante legal,
          una casa editorial o una agencia de gestión colectiva). Si presenta la notificación en
          representación de un tercero, debe estar en condiciones de acreditar esa
          representación si se lo solicitamos.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">2. Contenido requerido en la notificación</h2>
        <p className="mb-3">
          Para que podamos actuar, la notificación debe enviarse por escrito a{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.dmca}?subject=DMCA%20Takedown%20Notice`}
          >
            {LEGAL_OPERATOR.contact.dmca}
          </a>{' '}
          e incluir, de manera clara y verificable, los siguientes elementos exigidos por el
          artículo 17 U.S.C. § 512(c)(3):
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Identificación del titular</strong> de los derechos (nombre completo,
            dirección postal, teléfono y correo electrónico) y, en su caso, del representante
            autorizado.
          </li>
          <li>
            <strong>Identificación de la obra protegida</strong> cuya infracción se reclama
            (título, número de registro si aplica, o URL pública donde está publicada la obra
            original).
          </li>
          <li>
            <strong>Identificación del material infractor</strong> dentro de Collexionis, con
            información razonablemente suficiente para permitirnos localizarlo: URL exacta,
            nombre de usuario, identificador de la publicación, captura de pantalla cuando
            corresponda.
          </li>
          <li>
            <strong>Declaración de buena fe</strong> de que el uso denunciado no está autorizado
            por el titular, su representante o la ley.
          </li>
          <li>
            <strong>Declaración bajo juramento</strong>, sujeta a las penas de perjurio, de que
            la información es exacta y que el notificante está autorizado a actuar en nombre del
            titular.
          </li>
          <li>
            <strong>Firma física o electrónica</strong> del titular o de su representante.
          </li>
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">
          Recordatorio: el artículo 17 U.S.C. § 512(f) prevé responsabilidad civil por daños y
          perjuicios —incluidos costos legales y honorarios de abogado— frente al titular del
          contenido retirado y frente a Collexionis cuando se presenten notificaciones falsas o
          presentadas con conocimiento material de su falsedad. Las falsificaciones graves pueden
          además constituir delito en algunas jurisdicciones.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">3. Nuestro procedimiento al recibir la notificación</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Acusamos recibo de la notificación en un plazo razonable (normalmente 72 horas
            hábiles).
          </li>
          <li>
            Si la notificación cumple los requisitos formales, retiramos o inhabilitamos el
            acceso al contenido denunciado de manera expedita.
          </li>
          <li>
            Notificamos al usuario que publicó el contenido, entregándole una copia de la
            notificación (con los datos personales sensibles redactados cuando sea posible) y le
            informamos de su derecho a presentar una contra-notificación.
          </li>
          <li>
            Dejamos constancia de la acción en nuestro registro interno de incidencias de
            propiedad intelectual.
          </li>
        </ol>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">4. Contra-notificación</h2>
        <p className="mb-3">
          Si considera que su contenido fue retirado por error o como resultado de una
          identificación incorrecta, puede presentar una contra-notificación a{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.dmca}?subject=DMCA%20Counter-Notice`}
          >
            {LEGAL_OPERATOR.contact.dmca}
          </a>{' '}
          con los elementos exigidos por 17 U.S.C. § 512(g)(3):
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Su nombre completo, dirección postal, teléfono y correo electrónico.</li>
          <li>Identificación del material retirado y la URL en la que aparecía.</li>
          <li>
            Declaración bajo juramento, sujeta a penas de perjurio, manifestando que cree de
            buena fe que el retiro fue consecuencia de error o de una identificación incorrecta.
          </li>
          <li>
            Sometimiento voluntario a la jurisdicción de los tribunales competentes del lugar
            donde se ubica su domicilio o, si está fuera de los Estados Unidos, a los tribunales
            competentes donde Collexionis o su operador tengan domicilio.
          </li>
          <li>Su firma física o electrónica.</li>
        </ul>
        <p className="mt-3">
          Si recibimos una contra-notificación válida, reenviaremos copia al notificante
          original. Si este no inicia una acción judicial en un plazo de 10 a 14 días hábiles
          para impedir la reposición del contenido, podremos restablecerlo.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">5. Política de infractores reincidentes</h2>
        <p>
          Aplicamos una política de <strong>tres (3) avisos</strong>: los usuarios que acumulen
          tres notificaciones fundadas de infracción de propiedad intelectual verán su cuenta
          suspendida o cancelada definitivamente, junto con el contenido asociado. Podemos
          aplicar esta política de manera más estricta cuando exista evidencia de conducta
          dolosa, comercialización de material falsificado o reiteración clara incluso sin
          alcanzar el tercer aviso.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">6. Marcas registradas y material falsificado</h2>
        <p>
          Para reclamaciones de marcas registradas o denuncias de material falsificado (por
          ejemplo, cromos, cartas o merchandising apócrifos), utilice el mismo canal{' '}
          <a
            className="font-medium text-accent underline underline-offset-4"
            href={`mailto:${LEGAL_OPERATOR.contact.dmca}?subject=Trademark%20Complaint`}
          >
            {LEGAL_OPERATOR.contact.dmca}
          </a>{' '}
          indicando el número de registro de la marca, la jurisdicción en que está registrada y
          las URLs exactas del contenido denunciado. La venta o intento de venta de producto
          falsificado está expresamente prohibida por las{' '}
          <Link href="/legal/community" className="font-medium text-accent underline underline-offset-4">
            Normas de Comunidad
          </Link>
          .
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          <strong>Nota sobre marcas vs. derechos de autor:</strong> los procedimientos DMCA son,
          en sentido estricto, específicos de derechos de autor (17 U.S.C. § 512). Las
          reclamaciones de marca se rigen por la legislación marcaria de cada país (Lanham Act
          en EE. UU., Decisión 486/2000 de la CAN en Colombia, Reglamento (UE) 2017/1001 en la
          UE). Aplicamos un procedimiento equivalente de aviso, retirada cautelar y
          contra-notificación; al presentar una contra-notificación por marcas, se exigirá al
          usuario una declaración de buena fe que sustente uso autorizado, uso descriptivo, uso
          nominativo o agotamiento del derecho según corresponda.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">6-bis. Cumplimiento del Reglamento (UE) 2022/2065 (DSA)</h2>
        <p>
          Para usuarios y obras protegidas en la Unión Europea, Collexionis ofrece un
          mecanismo de <strong>notice and action</strong> conforme al Reglamento (UE) 2022/2065
          (Digital Services Act):
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>cualquier persona puede notificar contenido presuntamente ilícito por los canales descritos en la sección 2;</li>
          <li>las notificaciones se procesan de forma diligente, no discriminatoria y objetiva, con confirmación electrónica de recepción;</li>
          <li>el usuario afectado por una decisión de moderación recibe una <strong>declaración de motivos</strong> con las razones específicas, los hechos relevantes, la base jurídica o contractual aplicada y las vías de recurso disponibles (apelación interna y resolución extrajudicial certificada);</li>
          <li>se publicarán informes de transparencia conforme al artículo 15 del DSA cuando los umbrales aplicables se alcancen;</li>
          <li>punto de contacto único para autoridades y usuarios bajo el artículo 11 del DSA: <a className="font-medium text-accent underline underline-offset-4" href={`mailto:${LEGAL_OPERATOR.contact.legal}`}>{LEGAL_OPERATOR.contact.legal}</a>.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">7. Datos del agente designado</h2>
        <address className="not-italic">
          <p className="mb-1"><strong>Agente designado para notificaciones de propiedad intelectual</strong></p>
          <p className="mb-1">Operador: {LEGAL_OPERATOR.legalName}</p>
          <p className="mb-1">Identificación: {LEGAL_OPERATOR.legalId}</p>
          <p className="mb-1">Domicilio: {LEGAL_OPERATOR.city}</p>
          <p className="mb-1">
            Correo para notificaciones:{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href={`mailto:${LEGAL_OPERATOR.contact.dmca}`}
            >
              {LEGAL_OPERATOR.contact.dmca}
            </a>
          </p>
          <p className="mb-1">
            Canal alternativo:{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href={`mailto:${LEGAL_OPERATOR.contact.legal}`}
            >
              {LEGAL_OPERATOR.contact.legal}
            </a>
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            <strong>Registro DMCA / U.S. Copyright Office:</strong> el agente designado se
            encuentra en proceso de registro formal ante la Oficina de Derechos de Autor de los
            Estados Unidos conforme a 17 U.S.C. § 512(c)(2). El número de registro vigente se
            publicará en esta sección una vez confirmado por la Copyright Office. Mientras tanto,
            las notificaciones se reciben y procesan por los canales aquí indicados con plenos
            efectos legales para los usuarios y titulares en jurisdicciones que no exijan dicho
            registro federal.
          </p>
        </address>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold text-foreground">8. Relación con los Términos</h2>
        <p>
          Esta política complementa los{' '}
          <Link href="/legal/terms" className="font-medium text-accent underline underline-offset-4">
              Términos y Condiciones
          </Link>{' '}
          y las{' '}
          <Link href="/legal/community" className="font-medium text-accent underline underline-offset-4">
            Normas de Comunidad
          </Link>
          . En caso de conflicto entre documentos sobre la materia específica de propiedad
          intelectual, prevalece esta política.
        </p>
      </section>
    </LegalPageShell>
  );
}
