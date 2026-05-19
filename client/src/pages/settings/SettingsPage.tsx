import { useState } from 'react'
import { 
  Store, 
  Users, 
  Monitor, 
  ShieldCheck, 
  Bell, 
  Receipt,
  Save,
  Trash2,
  Plus
} from 'lucide-react'
import { cn } from '@/lib/utils'

type SettingSection = 'business' | 'users' | 'terminal' | 'security' | 'notifications'

export default function SettingsPage() {
  const [activeSection, setActiveSection] = useState<SettingSection>('business')

  const sections: { id: SettingSection; label: string; icon: any }[] = [
    { id: 'business', label: 'Business Profile', icon: Store },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'terminal', label: 'Terminal Config', icon: Monitor },
    { id: 'security', label: 'Security & Roles', icon: ShieldCheck },
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ]

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden bg-[var(--sf-bg)]">
      {/* Settings Navigation */}
      <aside className="w-64 lg:w-72 bg-white border-r border-gray-100 flex flex-col p-6 gap-2">
        <h1 className="text-xl font-black text-[var(--sf-blue)] mb-6 px-2">Settings</h1>
        {sections.map(section => (
          <button
            key={section.id}
            onClick={() => setActiveSection(section.id)}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all group",
              activeSection === section.id
                ? "bg-[var(--sf-orange)] text-white shadow-lg shadow-orange-500/20"
                : "text-gray-400 hover:bg-gray-50 hover:text-gray-600"
            )}
          >
            <section.icon size={20} className={cn(
              "transition-transform",
              activeSection === section.id ? "scale-110" : "group-hover:scale-110"
            )} />
            {section.label}
          </button>
        ))}
      </aside>

      {/* Settings Content */}
      <main className="flex-1 overflow-y-auto p-8 lg:p-12 scrollbar-thin scrollbar-thumb-gray-200">
        <div className="max-w-4xl mx-auto space-y-12 pb-20">
          {activeSection === 'business' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex justify-between items-end">
                <div>
                  <h2 className="text-2xl font-black text-[var(--sf-blue)]">Business Profile</h2>
                  <p className="text-sm text-gray-400 font-medium">Configure your store's identity and receipt details</p>
                </div>
                <button className="flex items-center gap-2 bg-[var(--sf-blue)] text-white font-bold px-6 py-2.5 rounded-xl shadow-lg shadow-blue-900/10 hover:bg-[#1a1e4a] transition-all text-sm">
                  <Save size={18} />
                  Save Changes
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Store Name</label>
                  <input
                    type="text"
                    defaultValue="IntMax Supermarket - Branch 01"
                    className="w-full px-5 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm outline-none focus:ring-2 focus:ring-[var(--sf-orange)]/20 focus:border-[var(--sf-orange)] transition-all font-bold text-[var(--sf-blue)]"
                  />
                </div>
                <div className="space-y-4">
                  <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Contact Number</label>
                  <input
                    type="text"
                    defaultValue="+123 456 7890"
                    className="w-full px-5 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm outline-none focus:ring-2 focus:ring-[var(--sf-orange)]/20 focus:border-[var(--sf-orange)] transition-all font-bold text-[var(--sf-blue)]"
                  />
                </div>
                <div className="md:col-span-2 space-y-4">
                  <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Store Address</label>
                  <textarea
                    defaultValue="123 Business Avenue, Suite 100, Metro Manila, Philippines"
                    rows={3}
                    className="w-full px-5 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm outline-none focus:ring-2 focus:ring-[var(--sf-orange)]/20 focus:border-[var(--sf-orange)] transition-all font-bold text-[var(--sf-blue)]"
                  />
                </div>
              </div>

              <div className="p-8 bg-white rounded-[2.5rem] border border-gray-100 shadow-sm space-y-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-orange-50 rounded-xl text-[var(--sf-orange)]">
                    <Receipt size={20} />
                  </div>
                  <h3 className="text-lg font-black text-[var(--sf-blue)]">Receipt Configuration</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Receipt Footer Note</label>
                    <input
                      type="text"
                      defaultValue="Thank you for shopping with us!"
                      className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-[var(--sf-orange)]/20 transition-all font-medium text-[var(--sf-blue)]"
                    />
                  </div>
                  <div className="space-y-4">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Tax Identification (TIN)</label>
                    <input
                      type="text"
                      defaultValue="000-123-456-789"
                      className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-[var(--sf-orange)]/20 transition-all font-medium text-[var(--sf-blue)]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'users' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex justify-between items-end">
                <div>
                  <h2 className="text-2xl font-black text-[var(--sf-blue)]">User Management</h2>
                  <p className="text-sm text-gray-400 font-medium">Manage employee access and permissions</p>
                </div>
                <button className="flex items-center gap-2 bg-[var(--sf-orange)] text-white font-bold px-6 py-2.5 rounded-xl shadow-lg shadow-orange-500/20 hover:bg-[#d95316] transition-all text-sm">
                  <Plus size={18} />
                  Add New User
                </button>
              </div>

              <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-gray-50/50">
                    <tr>
                      <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Employee</th>
                      <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Role</th>
                      <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Status</th>
                      <th className="px-8 py-5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {[
                      { name: 'John Doe', email: 'john@intmax.com', role: 'Admin', status: 'Active' },
                      { name: 'Jane Smith', email: 'jane@intmax.com', role: 'Manager', status: 'Active' },
                      { name: 'Mike Ross', email: 'mike@intmax.com', role: 'Cashier', status: 'Inactive' },
                    ].map((user, i) => (
                      <tr key={i} className="group hover:bg-gray-50/50 transition-all">
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-[var(--sf-blue)] text-white flex items-center justify-center font-black">
                              {user.name[0]}
                            </div>
                            <div>
                              <p className="font-bold text-[var(--sf-blue)]">{user.name}</p>
                              <p className="text-xs text-gray-400 font-medium">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-8 py-6 text-sm font-bold text-gray-600">{user.role}</td>
                        <td className="px-8 py-6">
                          <span className={cn(
                            "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider",
                            user.status === 'Active' ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-400"
                          )}>
                            {user.status}
                          </span>
                        </td>
                        <td className="px-8 py-6 text-center">
                          <button className="p-2 text-gray-300 hover:text-red-600 transition-colors">
                            <Trash2 size={18} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
