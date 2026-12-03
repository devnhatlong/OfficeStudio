// "Thay đổi Ảnh ▸ Từ Biểu tượng...": chọn một biểu tượng (offline) và dùng làm ảnh SVG — như kho Icons của Word.
import { useMemo, useState, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AlarmClock, Anchor, Apple, Award, Baby, Backpack, BadgeCheck, Banknote, BarChart3, Battery, Bell, Bike, Book, BookOpen, Bookmark,
  Briefcase, Brush, Bug, Building2, Bus, Cake, Calculator, Calendar, Camera, Car, ChartPie, CheckCircle2, Cloud, CloudRain, Coffee,
  Compass, Cpu, CreditCard, Crown, Database, Diamond, Dog, Droplet, Eye, Factory, Feather, FileText, Film, Flag, Flame, Flower2,
  Gamepad2, Gift, Globe, GraduationCap, Hammer, Handshake, Headphones, Heart, HeartPulse, Home, Hospital, Hourglass, Key, Landmark,
  Laptop, Leaf, Lightbulb, Lock, Mail, Map, MapPin, Medal, MessageCircle, Mic, Monitor, Moon, Mountain, Music, Newspaper, Package,
  Palette, PenTool, Phone, PiggyBank, Plane, Plug, Printer, Puzzle, Rocket, Scale, School, Search, Settings, Shield, ShoppingCart,
  Smile, Snowflake, Star, Stethoscope, Sun, Tag, Target, Thermometer, ThumbsUp, Timer, Train, Trash2, TreePine, Trophy, Truck,
  Umbrella, User, Users, Utensils, Video, Wallet, Wifi, Wrench, Zap,
} from 'lucide-react';
import type { AppApi } from '../appTypes';
import { Modal } from './ui';
import { useT } from '../i18n';
import { newImageAttrs, selectedImage, setImageAttrs } from '../editor/image';

type Icon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
const ICONS: [string, Icon][] = Object.entries({
  AlarmClock, Anchor, Apple, Award, Baby, Backpack, BadgeCheck, Banknote, BarChart3, Battery, Bell, Bike, Book, BookOpen, Bookmark,
  Briefcase, Brush, Bug, Building2, Bus, Cake, Calculator, Calendar, Camera, Car, ChartPie, CheckCircle2, Cloud, CloudRain, Coffee,
  Compass, Cpu, CreditCard, Crown, Database, Diamond, Dog, Droplet, Eye, Factory, Feather, FileText, Film, Flag, Flame, Flower2,
  Gamepad2, Gift, Globe, GraduationCap, Hammer, Handshake, Headphones, Heart, HeartPulse, Home, Hospital, Hourglass, Key, Landmark,
  Laptop, Leaf, Lightbulb, Lock, Mail, Map, MapPin, Medal, MessageCircle, Mic, Monitor, Moon, Mountain, Music, Newspaper, Package,
  Palette, PenTool, Phone, PiggyBank, Plane, Plug, Printer, Puzzle, Rocket, Scale, School, Search, Settings, Shield, ShoppingCart,
  Smile, Snowflake, Star, Stethoscope, Sun, Tag, Target, Thermometer, ThumbsUp, Timer, Train, Trash2, TreePine, Trophy, Truck,
  Umbrella, User, Users, Utensils, Video, Wallet, Wifi, Wrench, Zap,
}) as [string, Icon][];

const COLORS = ['#1f1f1f', '#2b7cd3', '#0f6e63', '#c00000', '#ed7d31', '#7030a0', '#70ad47', '#ffc000'];

/** Biểu tượng → ảnh SVG (data URL) để nhúng vào tài liệu. */
export function iconDataUrl(Ic: Icon, color: string) {
  const svg = renderToStaticMarkup(<Ic size={256} color={color} strokeWidth={1.6} />).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}

export function IconPickerDialog({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const list = useMemo(() => {
    const f = q.trim().toLowerCase();
    return f ? ICONS.filter(([n]) => n.toLowerCase().includes(f)) : ICONS;
  }, [q]);
  const ok = (name = pick) => {
    const ic = ICONS.find(([n]) => n === name)?.[1];
    if (!ic) return;
    const src = iconDataUrl(ic, color);
    // Đang chọn ảnh (Thay đổi Ảnh ▸ Từ Biểu tượng) thì thay ảnh; còn lại (Chèn ▸ Biểu tượng) thì chèn mới.
    if (selectedImage(app.editor)) setImageAttrs(app.editor, { src, crop: null, height: null });
    else app.editor.chain().focus().insertContent({ type: 'image', attrs: { ...newImageAttrs(src), width: '96px' } }).run();
    close();
  };
  return (
    <Modal
      title={t('img.iconsTitle')}
      onClose={close}
      width={620}
      footer={
        <>
          <span className="flex" />
          <button type="button" className="btn-primary" disabled={!pick} onClick={() => ok()}>
            {t('img.iconsInsert')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <div className="icp-bar">
        <input className="icp-search" autoFocus placeholder={t('img.iconsSearch')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="icp-colors" role="radiogroup" aria-label={t('img.iconsColor')}>
          {COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={color === c} className={`icp-color ${color === c ? 'on' : ''}`} style={{ background: c }} title={c} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      <div className="icp-grid">
        {list.map(([name, Ic]) => (
          <button key={name} type="button" className={`icp-cell ${pick === name ? 'on' : ''}`} title={name} onClick={() => setPick(name)} onDoubleClick={() => ok(name)}>
            <Ic size={34} color={color} strokeWidth={1.6} />
          </button>
        ))}
        {!list.length && <div className="muted">{t('img.iconsNone')}</div>}
      </div>
    </Modal>
  );
}
