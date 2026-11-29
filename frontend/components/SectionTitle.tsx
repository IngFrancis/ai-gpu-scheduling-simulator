export default function SectionTitle({
  title,
  detail,
  aside,
}: {
  title: string;
  detail?: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {detail ? <p>{detail}</p> : null}
      </div>
      {aside ? <div className="section-aside">{aside}</div> : null}
    </div>
  );
}
