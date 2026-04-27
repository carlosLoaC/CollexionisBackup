// components/seccions/ClanesSection.tsx
'use client'

export default function ClanesSeccion() {
  return (
    <section
      className="
        snap-start            /* punto de snap al inicio */
        flex-shrink-0         /* no encoge en el contenedor scroll */
        w-screen h-screen     /* ocupa 100% ancho y alto de viewport */
        flex flex-col         /* layout vertical */
        items-center          /* centrado horizontal */
        justify-center        /* centrado vertical */
        bg-collex-section     /* fondo personalizado */
        text-collex-text      /* color de texto personalizado */
        px-6                  /* padding horizontal */
        text-center
        space-y-6             /* separación vertical entre elementos */
      "
    >
      <h2 className="text-3xl font-serif font-bold text-collex-accent">
        Únete a un clan de coleccionistas
      </h2>
      <p className="max-w-2xl">
        Conecta con otros apasionados, comparte tu vitrina y forma parte de clanes que celebran la diversidad del coleccionismo.
      </p>
    </section>
  )
}
