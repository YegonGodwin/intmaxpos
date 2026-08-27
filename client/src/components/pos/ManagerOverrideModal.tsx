import { useState, useEffect, useCallback } from 'react'
import {
  ShieldAlert, ShieldCheck, KeyRound, X, AlertCircle,
  Loader2, Delete, Trash2, Tag, Percent, Landmark,
  CheckCircle2
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

export type OverrideActionType =
  | 'ITEM_VOID'
  | 'CART_CLEAR'
  | 'MANUAL_DISCOUNT'
  | 'LINE_DISCOUNT'
  | 'PRICE_OVERRIDE'
  | 'NO_SALE_DRAWER_OPEN'

export interface OverrideDetails {
  productName?: string
  sku?: string
  quantity?: number
  originalPrice?: number
  newPrice?: number
  discountType?: string
  discountValue?: number
  discountAmount?: number
  subtotal?: number
  cartItemCount?: number
  [key: string]: any
}

interface Props {
  isOpen: boolean
  action: OverrideActionType
  title?: string
  description?: string
  details?: OverrideDetails
  category?: 'sale' | 'inventory' | 'cash_drawer' | 'auth' | 'settings'
  severity?: 'low' | 'medium' | 'high' | 'critical'
  onClose: () => void
  onSuccess: (result: {
    authorizer: { id: string; username: string; role: string; email?: string }
    reason: string
    auditLogId: string
  }) => void
}

const ACTION_CONFIG: Record<OverrideActionType, {
  defaultTitle: string
  icon: React.ElementType
  colorCls: string
  bgCls: string
  borderCls: string
  badgeCls: string
  defaultSeverity: 'low' | 'medium' | 'high' | 'critical'
  defaultCategory: 'sale' | 'inventory' | 'cash_drawer' | 'auth' | 'settings'
  presetReasons: string[]
}> = {
  ITEM_VOID: {
    defaultTitle: 'Authorize Item Void',
    icon: Trash2,
    colorCls: 'text-red-600',
    bgCls: 'bg-red-50',
    borderCls: 'border-red-100',
    badgeCls: 'bg-red-100 text-red-700',
    defaultSeverity: 'high',
    defaultCategory: 'sale',
    presetReasons: [
      'Customer changed mind',
      'Wrong item scanned',
      'Damaged / Defective item',
      'Customer short on cash',
      'Barcode / SKU mismatch'
    ]
  },
  CART_CLEAR: {
    defaultTitle: 'Authorize Cart Void / Reset',
    icon: Trash2,
    colorCls: 'text-red-600',
    bgCls: 'bg-red-50',
    borderCls: 'border-red-100',
    badgeCls: 'bg-red-100 text-red-700',
    defaultSeverity: 'high',
    defaultCategory: 'sale',
    presetReasons: [
      'Customer cancelled entire order',
      'Cashier scanning mistake',
      'Customer unable to pay',
      'Register reset / test'
    ]
  },
  MANUAL_DISCOUNT: {
    defaultTitle: 'Authorize Manual Discount',
    icon: Percent,
    colorCls: 'text-blue-600',
    bgCls: 'bg-blue-50',
    borderCls: 'border-blue-100',
    badgeCls: 'bg-blue-100 text-blue-700',
    defaultSeverity: 'medium',
    defaultCategory: 'sale',
    presetReasons: [
      'Manager promotional deal',
      'Damaged packaging markdown',
      'VIP / Loyalty courtesy',
      'Customer service resolution',
      'Bulk purchase concession'
    ]
  },
  LINE_DISCOUNT: {
    defaultTitle: 'Authorize Line Item Discount',
    icon: Percent,
    colorCls: 'text-blue-600',
    bgCls: 'bg-blue-50',
    borderCls: 'border-blue-100',
    badgeCls: 'bg-blue-100 text-blue-700',
    defaultSeverity: 'medium',
    defaultCategory: 'sale',
    presetReasons: [
      'Item promotional special',
      'Near expiry markdown',
      'Defective packaging',
      'Manager price match'
    ]
  },
  PRICE_OVERRIDE: {
    defaultTitle: 'Authorize Price Override',
    icon: Tag,
    colorCls: 'text-amber-600',
    bgCls: 'bg-amber-50',
    borderCls: 'border-amber-100',
    badgeCls: 'bg-amber-100 text-amber-700',
    defaultSeverity: 'high',
    defaultCategory: 'sale',
    presetReasons: [
      'Price match competitor',
      'Damaged / open box discount',
      'Special negotiated deal',
      'Display label mismatch',
      'Manager special clearance'
    ]
  },
  NO_SALE_DRAWER_OPEN: {
    defaultTitle: 'Authorize No-Sale Drawer Opening',
    icon: Landmark,
    colorCls: 'text-purple-600',
    bgCls: 'bg-purple-50',
    borderCls: 'border-purple-100',
    badgeCls: 'bg-purple-100 text-purple-700',
    defaultSeverity: 'high',
    defaultCategory: 'cash_drawer',
    presetReasons: [
      'Provide small change notes to customer',
      'Manager float count / till audit',
      'Hardware / receipt printer test',
      'Drawer jammed / maintenance'
    ]
  }
}

export default function ManagerOverrideModal({
  isOpen,
  action,
  title,
  description,
  details = {},
  category,
  severity,
  onClose,
  onSuccess
}: Props) {
  const { activeBranchId } = useAuthStore()
  const config = ACTION_CONFIG[action] || ACTION_CONFIG.ITEM_VOID

  const [pin, setPin] = useState('')
  const [selectedReason, setSelectedReason] = useState(config.presetReasons[0] || '')
  const [customReason, setCustomReason] = useState('')
  const [isCustomReason, setIsCustomReason] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successAuthorizer, setSuccessAuthorizer] = useState<string | null>(null)

  // Reset state when opening
  useEffect(() => {
    if (isOpen) {
      setPin('')
      setSelectedReason(config.presetReasons[0] || '')
      setCustomReason('')
      setIsCustomReason(false)
      setError('')
      setSuccessAuthorizer(null)
    }
  }, [isOpen, action, config.presetReasons])

  const handleAuthorize = useCallback(async (pinToSubmit?: string) => {
    const finalPin = pinToSubmit || pin
    if (!finalPin || finalPin.length < 4) {
      setError('Please enter at least 4 digits for the Manager PIN')
      return
    }

    const finalReason = isCustomReason ? customReason.trim() : selectedReason
    if (!finalReason) {
      setError('Please select or specify a reason for this override')
      return
    }

    setSubmitting(true)
    setError('')

    try {
      const payload = {
        pin: finalPin,
        action,
        category: category || config.defaultCategory,
        severity: severity || config.defaultSeverity,
        reason: finalReason,
        details,
        branchId: activeBranchId || undefined
      }

      const { data } = await api.post('/audit-logs/verify-override-pin', payload)

      setSuccessAuthorizer(data.authorizer.username)

      setTimeout(() => {
        onSuccess({
          authorizer: data.authorizer,
          reason: finalReason,
          auditLogId: data.auditLog.id
        })
        onClose()
      }, 500)
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Invalid Manager PIN. Authorization rejected.'
      setError(msg)
      setPin('')
    } finally {
      setSubmitting(false)
    }
  }, [pin, isCustomReason, customReason, selectedReason, action, category, config.defaultCategory, config.defaultSeverity, severity, details, activeBranchId, onSuccess, onClose])

  // Keypad button click handler
  const handleKeypadPress = (val: string) => {
    setError('')
    if (val === 'CLEAR') {
      setPin('')
      return
    }
    if (val === 'BACKSPACE') {
      setPin(prev => prev.slice(0, -1))
      return
    }
    if (pin.length < 8) {
      const newPin = pin + val
      setPin(newPin)
      // Auto-submit if standard 4-digit PIN is entered and reason is selected
      if (newPin.length === 4 && (isCustomReason ? customReason.trim() : selectedReason)) {
        handleAuthorize(newPin)
      }
    }
  }

  // Handle physical keyboard typing
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't capture when typing in custom reason input
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        if (e.key === 'Escape') {
          onClose()
        }
        return
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault()
        handleKeypadPress(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        handleKeypadPress('BACKSPACE')
      } else if (e.key === 'Enter') {
        e.preventDefault()
        handleAuthorize()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, pin, selectedReason, customReason, isCustomReason, handleAuthorize, onClose])

  if (!isOpen) return null

  const IconComponent = config.icon

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl p-6 sm:p-7 w-full max-w-lg shadow-2xl border border-gray-100 flex flex-col gap-5 animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={cn(
              'w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0',
              config.bgCls, config.colorCls, config.borderCls
            )}>
              <IconComponent size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={cn('px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider', config.badgeCls)}>
                  Security Override
                </span>
                <span className="flex items-center gap-1 text-[10px] font-bold text-gray-400">
                  <ShieldAlert size={12} className="text-amber-500" />
                  Audit Logged
                </span>
              </div>
              <h2 className="text-base font-black text-gray-900 tracking-tight mt-0.5">
                {title || config.defaultTitle}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-400 hover:text-gray-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Cancel"
          >
            <X size={16} />
          </button>
        </div>

        {/* Action Details Card */}
        <div className="bg-gray-50/80 rounded-2xl p-3.5 border border-gray-200/60 text-xs text-gray-700 space-y-1.5">
          {description && (
            <p className="font-semibold text-gray-800">{description}</p>
          )}

          {action === 'ITEM_VOID' && details.productName && (
            <div className="flex justify-between items-center">
              <span className="font-medium text-gray-500">Voiding Item:</span>
              <span className="font-bold text-red-600">
                {details.quantity ?? 1}x {details.productName} ({formatCurrency(Number(details.originalPrice ?? 0) * (details.quantity ?? 1))})
              </span>
            </div>
          )}

          {action === 'PRICE_OVERRIDE' && (
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-medium text-gray-500">Product:</span>
                <span className="font-bold text-gray-900">{details.productName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-medium text-gray-500">Price Adjustment:</span>
                <span className="font-bold">
                  <span className="text-gray-400 line-through mr-1.5">{formatCurrency(Number(details.originalPrice ?? 0))}</span>
                  <span className="text-amber-600 font-black">➔ {formatCurrency(Number(details.newPrice ?? 0))}</span>
                </span>
              </div>
            </div>
          )}

          {action === 'MANUAL_DISCOUNT' && (
            <div className="flex justify-between items-center">
              <span className="font-medium text-gray-500">Discount Amount:</span>
              <span className="font-bold text-blue-600">
                {details.discountType === 'percentage'
                  ? `${details.discountValue}% off (-${formatCurrency(Number(details.discountAmount ?? 0))})`
                  : `-${formatCurrency(Number(details.discountAmount ?? details.discountValue ?? 0))}`
                }
              </span>
            </div>
          )}

          {action === 'CART_CLEAR' && (
            <div className="flex justify-between items-center">
              <span className="font-medium text-gray-500">Items to Void:</span>
              <span className="font-bold text-red-600">{details.cartItemCount ?? 0} item(s)</span>
            </div>
          )}

          {action === 'NO_SALE_DRAWER_OPEN' && (
            <div className="flex justify-between items-center text-purple-700 font-semibold">
              <span>Till Drawer Trigger:</span>
              <span>Physical drawer kick command will be logged</span>
            </div>
          )}
        </div>

        {/* Override Reason Selection */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center justify-between">
            <span>Authorization Reason *</span>
            <button
              type="button"
              onClick={() => {
                setIsCustomReason(!isCustomReason)
                if (!isCustomReason) setCustomReason('')
              }}
              className="text-[10px] text-[var(--sf-orange)] hover:underline font-bold"
            >
              {isCustomReason ? 'Choose Preset' : '+ Custom Reason'}
            </button>
          </label>

          {isCustomReason ? (
            <input
              type="text"
              placeholder="Type specific reason for this manager override..."
              value={customReason}
              onChange={e => setCustomReason(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:border-[var(--sf-orange)] outline-none transition"
              autoFocus
            />
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {config.presetReasons.map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedReason(r)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all border text-left',
                    selectedReason === r
                      ? 'bg-gray-900 text-white border-gray-900 shadow-xs'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100 hover:text-gray-900'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* PIN Input & Keypad Display */}
        <div className="space-y-3 pt-1 border-t border-gray-100">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
              <KeyRound size={13} className="text-gray-400" />
              Manager PIN
            </span>
            <span className="text-[10px] text-gray-400 font-medium">Use keypad or keyboard</span>
          </div>

          {/* Masked PIN Indicator */}
          <div className="flex items-center justify-center gap-3 py-2 bg-gray-50 rounded-2xl border border-gray-200">
            {[0, 1, 2, 3].map(index => {
              const hasDigit = pin.length > index
              return (
                <div
                  key={index}
                  className={cn(
                    'w-4 h-4 rounded-full transition-all flex items-center justify-center border',
                    hasDigit
                      ? 'bg-gray-900 border-gray-900 scale-110 shadow-xs'
                      : 'bg-white border-gray-300'
                  )}
                >
                  {hasDigit && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </div>
              )
            })}
            {pin.length > 4 && (
              <span className="text-xs font-black text-gray-700 ml-1">+{pin.length - 4}</span>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2 border border-red-200 animate-in shake duration-200">
              <AlertCircle size={15} className="shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Success Flash */}
          {successAuthorizer && (
            <div className="p-3 bg-green-50 text-green-700 text-xs font-bold rounded-xl flex items-center gap-2 border border-green-200">
              <CheckCircle2 size={16} className="text-green-600 shrink-0" />
              <span>Authorized by {successAuthorizer}! Executing action...</span>
            </div>
          )}

          {/* Touch-Friendly Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACKSPACE'].map(key => {
              const isClear = key === 'CLEAR'
              const isBackspace = key === 'BACKSPACE'

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeypadPress(key)}
                  disabled={submitting}
                  className={cn(
                    'py-3 rounded-xl text-sm font-bold transition-all active:scale-95 flex items-center justify-center cursor-pointer disabled:opacity-50 select-none',
                    isClear
                      ? 'bg-gray-100 text-gray-500 hover:bg-gray-200 text-xs uppercase'
                      : isBackspace
                        ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-900 border border-gray-200/80 font-black text-base shadow-2xs'
                  )}
                >
                  {isBackspace ? <Delete size={18} /> : isClear ? 'C' : key}
                </button>
              )
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleAuthorize()}
            disabled={submitting || pin.length < 4}
            className={cn(
              'flex-1 py-3 px-4 rounded-xl text-white text-xs font-black shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer',
              config.badgeCls.includes('red')
                ? 'bg-red-600 hover:bg-red-700 shadow-red-600/20'
                : config.badgeCls.includes('blue')
                  ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'
                  : config.badgeCls.includes('amber')
                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                    : 'bg-gray-900 hover:bg-black shadow-gray-900/20'
            )}
          >
            {submitting ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <ShieldCheck size={15} />
                <span>Authorize & Log</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  )
}
