import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Loader2, Mail, MapPin, Phone } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';

export default function ContactView() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<{
    message: string;
    referenceId: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setConfirmation(null);
    setBusy(true);
    try {
      const data = await apiRequest<{
        message: string;
        referenceId: string;
      }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      setConfirmation(data);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send enquiry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <section className="bg-care-header border-b border-[#D6E3F0]">
        <div className="max-w-[1120px] mx-auto px-6 py-10 lg:py-12">
          <p className="text-sm font-semibold text-[#0D9488] mb-2">Support & Onboarding</p>
          <h1 className="text-3xl font-bold text-[#102A43] tracking-tight mb-3">
            Contact the CareNexus Team
          </h1>
          <p className="text-base text-[#486581] leading-relaxed max-w-2xl">
            Reach out for clinic onboarding, platform questions, physician account
            provisioning, or technical support. Submitted enquiries are logged directly for
            our administrators.
          </p>
        </div>
      </section>

      <div className="max-w-[1120px] mx-auto px-6 py-10 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-[#D6E3F0] rounded-xl p-6 space-y-5">
              <h2 className="text-base font-semibold text-[#102A43]">Care Coordination Desk</h2>
              <div className="space-y-4 text-sm text-[#486581]">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-[#102A43]">General & Support Email</p>
                    <p>support@carenexus.example</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#F0FDFA] text-[#0D9488] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-[#102A43]">Onboarding Desk</p>
                    <p className="tabular-nums">+1 (555) 230-4400</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-[#102A43]">Support Hours</p>
                    <p>Monday – Friday, 08:00 – 18:00 local clinic time</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-[#102A43]">Administrative Office</p>
                    <p>420 Medical Plaza, Suite 700</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#7F1D1D]">
              <p className="font-semibold mb-1 text-[#DC2626]">Medical Emergency Notice</p>
              <p className="leading-relaxed">
                Do not use the contact form for urgent or life-threatening medical needs.
                Call your local emergency services directly.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#D6E3F0] rounded-xl p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-[#102A43] mb-6">Send an Enquiry</h2>

            {confirmation && (
              <div className="mb-6 p-4 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-[#14532D]">{confirmation.message}</p>
                  <p className="text-[#166534] mt-1 font-mono text-xs tabular-nums">
                    Reference ID: {confirmation.referenceId}
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-6 p-4 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Phone (Optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Subject *</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Clinic onboarding request"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Message *</label>
                <textarea
                  rows={5}
                  required
                  minLength={10}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us how we can assist your team or account..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="btn-care-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Enquiry
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
