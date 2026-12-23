export default function Card({ title, icon: Icon, action, className = '', bodyClassName = 'p-4', children }) {
  return (
    <section className={`rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            {Icon && <Icon className="size-4 text-brand-600" />}
            {title}
          </h2>
          {action}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}
