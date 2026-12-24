import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

const palette = ['#087F5B', '#20A779', '#1D6FB8', '#B7791F', '#7C5CBF', '#6B7280']
const axis = { fontSize: 11, fill: '#5B6B66' }

export function TrendChart({ data, height = 260, lang }: { data: { period: string; total: number; resolved: number }[]; height?: number; lang: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="totalFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#087F5B" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#087F5B" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E7EEEB" />
        <XAxis dataKey="period" tick={axis} tickLine={false} axisLine={{ stroke: '#DCE5E1' }} />
        <YAxis tick={axis} tickLine={false} axisLine={false} width={44} />
        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #DCE5E1' }} />
        <Area type="monotone" dataKey="total" stroke="#087F5B" strokeWidth={2} fill="url(#totalFill)" name={lang === 'ar' ? 'إجمالي' : 'Total'} />
        <Line type="monotone" dataKey="resolved" stroke="#20A779" strokeWidth={2} dot={false} name={lang === 'ar' ? 'تم حلها' : 'Resolved'} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function CategoryBar({ data, height = 260, lang }: { data: { name: string; count: number; color?: string }[]; height?: number; lang: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E7EEEB" horizontal={false} />
        <XAxis type="number" tick={axis} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="name" tick={axis} width={110} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #DCE5E1' }} />
        <Bar dataKey="count" radius={[0, 4, 4, 0]} name={lang === 'ar' ? 'بلاغات' : 'Reports'}>
          {data.map((entry, index) => (
            <Cell key={index} fill={entry.color || palette[index % palette.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function StatusPie({ data, height = 240, lang }: { data: { name: string; value: number; color?: string }[]; height?: number; lang: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={54} outerRadius={86} paddingAngle={2}>
          {data.map((entry, index) => (
            <Cell key={index} fill={entry.color || palette[index % palette.length]} />
          ))}
        </Pie>
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #DCE5E1' }} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function RegionBar({ data, height = 280, lang }: { data: { name: string; count: number }[]; height?: number; lang: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 40 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E7EEEB" />
        <XAxis dataKey="name" tick={{ ...axis, fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={60} tickLine={false} axisLine={{ stroke: '#DCE5E1' }} />
        <YAxis tick={axis} tickLine={false} axisLine={false} width={44} />
        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #DCE5E1' }} />
        <Bar dataKey="count" fill="#087F5B" radius={[4, 4, 0, 0]} name={lang === 'ar' ? 'بلاغات' : 'Reports'} />
      </BarChart>
    </ResponsiveContainer>
  )
}
