'use client';

import { useMemo, useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch, Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form';
import { FloatingInput } from '@/components/ui/floating-input';
import { FloatingTextarea } from '@/components/ui/floating-textarea';
import {
  FloatingSelect,
  FloatingSelectContent,
  FloatingSelectItem,
  FloatingSelectGroup,
  FloatingSelectLabel,
  FloatingSelectSeparator,
  FloatingSelectTrigger,
  FloatingSelectValue,
} from '@/components/ui/floating-select';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CalendarIcon, ClipboardCopy, Plus, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { FinancialRelease, FinancialReleaseType } from '@/types/financial-release';
import { useCreateRelease, useUpdateRelease } from '@/hooks/use-releases';
import { useCategories, useCreateCategory } from '@/hooks/use-categories';
import { useSettings } from '@/providers/settings-provider';
import { useSystemConfig } from '@/hooks/use-system-config';
import { AiPdfProcessor } from './ai-pdf-processor';

interface ReleaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: FinancialReleaseType;
  month: number;
  year: number;
  release?: FinancialRelease | null;
}

function SubcategorySummary({
  control,
  formatCurrency,
}: {
  control: Control<{ subcategories: { category: string; value: number }[]; value: number; [key: string]: unknown }>;
  formatCurrency: (v: number) => string;
}) {
  const subcategories = useWatch({ control, name: 'subcategories' }) ?? [];
  const total = useWatch({ control, name: 'value' }) ?? 0;
  const sum = subcategories.reduce((acc: number, s: { value: number }) => acc + s.value, 0);
  const match = sum <= total + 0.01;
  return (
    <div className={cn('text-xs text-right', match ? 'text-muted-foreground' : 'text-destructive font-medium')}>
      {formatCurrency(sum)} / {formatCurrency(total)}
    </div>
  );
}

/**
 * Every time the sheet opens, the body is remounted (new key) so the form and all local
 * state start from the release being edited (or blank), via initial state instead of a
 * reset effect. The body stays mounted while closed so the exit animation keeps its content.
 */
export function ReleaseDialog(props: ReleaseDialogProps) {
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(props.open);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setSession((n) => n + 1);
  }
  return <ReleaseDialogBody key={session} {...props} />;
}

function formValuesFor(release: FinancialRelease | null | undefined) {
  if (!release) {
    return { name: '', value: 0, day: 1, category: '', observations: '', subcategories: [] };
  }
  return {
    name: release.name,
    value: release.value,
    day: release.day,
    category: release.category?.id || '',
    observations: release.observations || '',
    subcategories: (release.subcategories ?? []).map((s) => ({
      category: s.category?.id ?? '',
      value: s.value,
    })),
  };
}

function ReleaseDialogBody({
  open,
  onOpenChange,
  type,
  month,
  year,
  release,
}: ReleaseDialogProps) {
  const isEditing = !!release;
  const createMutation = useCreateRelease();
  const updateMutation = useUpdateRelease();
  const { t, getMonthLabel, formatDisplayValue } = useSettings();
  const [displayValue, setDisplayValue] = useState(() =>
    release ? formatDisplayValue(release.value) : '',
  );
  const { data: allCategories = [] } = useCategories();
  const { data: systemConfig } = useSystemConfig();
  const categories = useMemo(
    () => allCategories.filter((cat) => (cat.type as string) === type || cat.type === 'B'),
    [allCategories, type],
  );

  const [aiViewActive, setAiViewActive] = useState(false);
  const [aiProcessing, setAiProcessing] = useState(false);

  const subcategorySchema = z.object({
    category: z.string().min(1, t('categoryRequired')),
    value: z.number({ error: t('invalidValue') }),
  });

  const formSchema = z.object({
    name: z.string().min(1, t('descriptionRequired')).max(30, t('maxChars')),
    value: z.number({ error: t('invalidValue') }).min(0.01, t('valueMustBePositive')),
    day: z.number({ error: t('invalidDay') }).min(1, t('invalidDay')).max(31, t('invalidDay')),
    category: z.string().min(1, t('categoryRequired')),
    observations: z.string().max(200, t('maxCharsObservations')),
    subcategories: z.array(subcategorySchema),
  });

  type FormValues = z.infer<typeof formSchema>;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: formValuesFor(release),
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'subcategories',
  });

  const selectedCategoryId = useWatch({ control: form.control, name: 'category' });
  const watchedSubcategories = useWatch({ control: form.control, name: 'subcategories' });
  const selectedCategory = allCategories.find((c) => c.id === selectedCategoryId);

  const directCategories = useMemo(() => {
    const base = categories.filter((c) => c.allowDirectEntry !== false);
    const currentId = release?.category?.id;
    if (isEditing && currentId && !base.some((c) => c.id === currentId)) {
      const current = allCategories.find((c) => c.id === currentId);
      if (current) {
        return [...base, current].sort((a, b) => a.name.localeCompare(b.name));
      }
    }
    return base;
  }, [categories, allCategories, isEditing, release]);

  const childCategories = useMemo(
    () =>
      allCategories
        .filter((c) => c.parents?.includes(selectedCategoryId))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allCategories, selectedCategoryId],
  );

  const otherSubCategories = useMemo(() => {
    const childIds = new Set(childCategories.map((c) => c.id));
    return categories.filter(
      (c) => c.id !== selectedCategoryId && !childIds.has(c.id),
    );
  }, [categories, childCategories, selectedCategoryId]);

  const canCreateInline = (selectedCategory?.parents?.length ?? 0) === 0;
  // Report of an accepted AI analysis, sent along with the release. The AI accept also
  // auto-submits in the same tick, so it passes the report explicitly (state is not
  // updated yet); a later manual submit (e.g. after fixing a validation error) uses state.
  const [pendingAiReport, setPendingAiReport] = useState<string | null>(null);
  const savedReportRef = useRef<HTMLTextAreaElement>(null);
  const createCategoryMutation = useCreateCategory();
  const [creatingSubIndex, setCreatingSubIndex] = useState<number | null>(null);
  const [newSubName, setNewSubName] = useState('');
  // Modo "single": uma sub opcional, sem valor (o valor gravado é o total).
  const [singleSubId, setSingleSubId] = useState(
    () => release?.subcategories?.[0]?.category?.id ?? '',
  );
  const [creatingSingle, setCreatingSingle] = useState(false);

  const createSubInline = async (): Promise<string | null> => {
    const name = newSubName.trim();
    if (!name || !selectedCategory) return null;
    try {
      const created = await createCategoryMutation.mutateAsync({
        name,
        type: selectedCategory.type,
        parents: [selectedCategory.id],
        allowDirectEntry: false,
      });
      setNewSubName('');
      return created.id;
    } catch {
      toast.error(t('saveFailed'));
      return null;
    }
  };

  const handleCreateInline = async (index: number) => {
    const id = await createSubInline();
    if (!id) return;
    form.setValue(`subcategories.${index}.category`, id);
    setCreatingSubIndex(null);
  };

  const handleCreateInlineSingle = async () => {
    const id = await createSubInline();
    if (!id) return;
    setSingleSubId(id);
    setCreatingSingle(false);
  };
  const showSubcategories = selectedCategory?.allowSubcategories === true;
  const singleSubMode =
    showSubcategories && selectedCategory?.subcategoryMode === 'single';
  const showAiIntegration =
    showSubcategories &&
    selectedCategory?.allowAiIntegration === true &&
    systemConfig?.aiIntegrationEnabled === true;

  const [subDisplayValues, setSubDisplayValues] = useState<string[]>(() =>
    (release?.subcategories ?? []).map((s) => formatDisplayValue(s.value)),
  );

  const submit = async (values: FormValues, aiReport: string | null) => {
    const subcategories = !showSubcategories
      ? undefined
      : singleSubMode
        ? singleSubId
          ? [{ category: singleSubId, value: values.value }]
          : []
        : (values.subcategories ?? []);

    if (!singleSubMode && subcategories && subcategories.length > 0) {
      const sum = subcategories.reduce((acc, s) => acc + s.value, 0);
      if (sum > values.value + 0.01) {
        form.setError('subcategories', { message: t('subcategorySumMismatch') });
        return;
      }
    }

    try {
      const payload = {
        ...values,
        type,
        month,
        year,
        subcategories,
        ...(aiReport !== null ? { aiReport } : {}),
      };
      if (isEditing && release?.id) {
        await updateMutation.mutateAsync({ id: release.id, data: payload });
        toast.success(t('releaseUpdated'));
      } else {
        await createMutation.mutateAsync(payload);
        toast.success(t('releaseSaved'));
      }
      onOpenChange(false);
    } catch {
      toast.error(t('saveFailed'));
    }
  };

  const onSubmit = (values: FormValues) => submit(values, pendingAiReport);

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && aiProcessing) return;
    if (!newOpen) {
      setAiViewActive(false);
      setAiProcessing(false);
    }
    onOpenChange(newOpen);
  };

  const handleAiAccept = async (result: {
    total: number;
    subcategories: Array<{ categoryId: string; name: string; value: number }>;
    report: string;
  }) => {
    setPendingAiReport(result.report);
    form.setValue('value', result.total);
    form.setValue(
      'subcategories',
      result.subcategories.map((s) => ({ category: s.categoryId, value: s.value })),
    );
    setDisplayValue(formatDisplayValue(result.total));
    setSubDisplayValues(result.subcategories.map((s) => formatDisplayValue(s.value)));
    setAiViewActive(false);

    await form.handleSubmit((values) => submit(values, result.report))();
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        hideClose={aiProcessing}
        onInteractOutside={(e) => { if (aiProcessing) e.preventDefault(); }}
        onEscapeKeyDown={(e) => { if (aiProcessing) e.preventDefault(); }}
      >
        <SheetHeader>
          <SheetTitle>
            {aiViewActive ? t('fillWithAi') : isEditing ? t('edit') : t('add')}
            <span className="text-sm font-normal text-muted-foreground ml-2">
              — {getMonthLabel(month)}/{year}
            </span>
          </SheetTitle>
        </SheetHeader>

        {aiViewActive ? (
          <div className="mt-8 flex-1 min-h-0 flex flex-col">
            <AiPdfProcessor
              onAccept={handleAiAccept}
              onBack={() => setAiViewActive(false)}
              onProcessingChange={setAiProcessing}
            />
          </div>
        ) : (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 mt-8">
            <FormField
              control={form.control}
              name="day"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <div className="relative">
                          <button
                            type="button"
                            className={cn(
                              'flex h-12 w-full items-center rounded-lg border border-input bg-transparent px-3 pt-5 pb-1 text-sm shadow-xs transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary text-left',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {field.value ? `${t('dayPrefix')} ${field.value}` : t('selectDay')}
                          </button>
                          <span className="absolute left-3 top-2.5 text-xs text-muted-foreground pointer-events-none">
                            {t('day')}
                          </span>
                        </div>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={new Date(year, month - 1, field.value)}
                        onSelect={(date) => {
                          if (date) {
                            field.onChange(date.getDate());
                          }
                        }}
                        month={new Date(year, month - 1)}
                        disableNavigation
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div className="relative">
                      <FloatingInput
                        label={t('description')}
                        maxLength={30}
                        {...field}
                      />
                      <div className="text-xs text-muted-foreground text-right mt-1">
                        {field.value?.length || 0}/30
                      </div>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <div className="relative">
                        <SelectTrigger
                          className={cn(
                            'h-12 rounded-lg pt-5 pb-1 text-sm',
                            !field.value && 'text-muted-foreground'
                          )}
                        >
                          <SelectValue placeholder={t('category')} />
                        </SelectTrigger>
                        <span className="absolute left-3 top-2.5 text-xs text-muted-foreground pointer-events-none">
                          {t('category')}
                        </span>
                      </div>
                    </FormControl>
                    <SelectContent>
                      {directCategories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="value"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <FloatingInput
                      label={t('value')}
                      type="text"
                      inputMode="numeric"
                      value={displayValue}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        const cents = parseInt(digits, 10) || 0;
                        const numeric = cents / 100;
                        if (cents === 0) {
                          setDisplayValue('');
                          field.onChange(0);
                        } else {
                          setDisplayValue(formatDisplayValue(numeric));
                          field.onChange(numeric);
                        }
                      }}
                      onBlur={field.onBlur}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {singleSubMode && (
              <div className="space-y-2 rounded-lg border p-3">
                <FloatingSelect
                  value={singleSubId || '__none__'}
                  onValueChange={(value) => {
                    if (value === '__create__') {
                      setCreatingSingle(true);
                      setNewSubName('');
                      return;
                    }
                    setSingleSubId(value === '__none__' ? '' : value);
                  }}
                >
                  <FloatingSelectTrigger
                    label={t('subcategoryOptional')}
                    className={cn(!singleSubId && 'text-muted-foreground')}
                  >
                    <FloatingSelectValue />
                  </FloatingSelectTrigger>
                  <FloatingSelectContent>
                    <FloatingSelectItem value="__none__">
                      {t('noSubcategory')}
                    </FloatingSelectItem>
                    {childCategories.length > 0 && (
                      <>
                        <FloatingSelectSeparator />
                        <FloatingSelectGroup>
                          <FloatingSelectLabel>
                            {t('childrenOfPrefix')} {selectedCategory?.name}
                          </FloatingSelectLabel>
                          {childCategories.map((cat) => (
                            <FloatingSelectItem key={cat.id} value={cat.id}>
                              {cat.name}
                            </FloatingSelectItem>
                          ))}
                        </FloatingSelectGroup>
                      </>
                    )}
                    {otherSubCategories.length > 0 && (
                      <>
                        <FloatingSelectSeparator />
                        <FloatingSelectGroup>
                          <FloatingSelectLabel>
                            {t('otherCategories')}
                          </FloatingSelectLabel>
                          {otherSubCategories.map((cat) => (
                            <FloatingSelectItem key={cat.id} value={cat.id}>
                              {cat.name}
                            </FloatingSelectItem>
                          ))}
                        </FloatingSelectGroup>
                      </>
                    )}
                    {canCreateInline && (
                      <>
                        <FloatingSelectSeparator />
                        <FloatingSelectItem value="__create__">
                          {t('createNewCategory')}
                        </FloatingSelectItem>
                      </>
                    )}
                  </FloatingSelectContent>
                </FloatingSelect>

                {creatingSingle && (
                  <div className="flex items-center gap-2 pl-1">
                    <div className="flex-1">
                      <FloatingInput
                        label={t('newCategoryName')}
                        value={newSubName}
                        maxLength={50}
                        autoFocus
                        onChange={(e) => setNewSubName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCreateInlineSingle();
                          }
                        }}
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!newSubName.trim() || createCategoryMutation.isPending}
                      onClick={handleCreateInlineSingle}
                    >
                      {createCategoryMutation.isPending ? t('saving') : t('save')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setCreatingSingle(false);
                        setNewSubName('');
                      }}
                    >
                      {t('cancel')}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {showSubcategories && !singleSubMode && (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{t('subcategories')}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      append({ category: '', value: 0 });
                      setSubDisplayValues((prev) => [...prev, '']);
                    }}
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    {t('addSubcategory')}
                  </Button>
                </div>
                {showAiIntegration && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setAiViewActive(true)}
                  >
                    <Sparkles className="h-3 w-3 mr-1" />
                    {t('fillWithAi')}
                  </Button>
                )}

                {fields.map((field, index) => (
                  <div key={field.id} className="space-y-2">
                  <div className="flex items-start gap-2">
                    <FormField
                      control={form.control}
                      name={`subcategories.${index}.category`}
                      render={({ field: categoryField }) => {
                        const isUsedElsewhere = (catId: string) =>
                          watchedSubcategories?.some(
                            (sub, subIndex) =>
                              subIndex !== index && sub.category === catId,
                          );
                        return (
                        <FormItem className="flex-1">
                          <FloatingSelect
                            onValueChange={(value) => {
                              if (value === '__create__') {
                                setCreatingSubIndex(index);
                                setNewSubName('');
                                return;
                              }
                              categoryField.onChange(value);
                            }}
                            value={categoryField.value}
                          >
                            <FormControl>
                              <FloatingSelectTrigger
                                label={t('subcategoryName')}
                                className={cn(
                                  !categoryField.value && 'text-muted-foreground'
                                )}
                              >
                                <FloatingSelectValue placeholder={t('category')} />
                              </FloatingSelectTrigger>
                            </FormControl>
                            <FloatingSelectContent>
                              {childCategories.length > 0 && (
                                <FloatingSelectGroup>
                                  <FloatingSelectLabel>
                                    {t('childrenOfPrefix')} {selectedCategory?.name}
                                  </FloatingSelectLabel>
                                  {childCategories.map((cat) => (
                                    <FloatingSelectItem
                                      key={cat.id}
                                      value={cat.id}
                                      disabled={isUsedElsewhere(cat.id)}
                                    >
                                      {cat.name}
                                    </FloatingSelectItem>
                                  ))}
                                </FloatingSelectGroup>
                              )}
                              {otherSubCategories.length > 0 && (
                                <>
                                  {childCategories.length > 0 && (
                                    <FloatingSelectSeparator />
                                  )}
                                  <FloatingSelectGroup>
                                    <FloatingSelectLabel>
                                      {t('otherCategories')}
                                    </FloatingSelectLabel>
                                    {otherSubCategories.map((cat) => (
                                      <FloatingSelectItem
                                        key={cat.id}
                                        value={cat.id}
                                        disabled={isUsedElsewhere(cat.id)}
                                      >
                                        {cat.name}
                                      </FloatingSelectItem>
                                    ))}
                                  </FloatingSelectGroup>
                                </>
                              )}
                              {canCreateInline && (
                                <>
                                  <FloatingSelectSeparator />
                                  <FloatingSelectItem value="__create__">
                                    {t('createNewCategory')}
                                  </FloatingSelectItem>
                                </>
                              )}
                            </FloatingSelectContent>
                          </FloatingSelect>
                          <FormMessage />
                        </FormItem>
                        );
                      }}
                    />
                    <FormField
                      control={form.control}
                      name={`subcategories.${index}.value`}
                      render={({ field: valField }) => (
                        <FormItem className="w-32">
                          <FormControl>
                            <FloatingInput
                              label={t('value')}
                              type="text"
                              inputMode="numeric"
                              value={subDisplayValues[index] ?? ''}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '');
                                const cents = parseInt(digits, 10) || 0;
                                const numeric = cents / 100;
                                setSubDisplayValues((prev) => {
                                  const next = [...prev];
                                  next[index] = cents === 0 ? '' : formatDisplayValue(numeric);
                                  return next;
                                });
                                valField.onChange(numeric);
                              }}
                              onBlur={valField.onBlur}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 mt-2 shrink-0 hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        remove(index);
                        setSubDisplayValues((prev) => prev.filter((_, i) => i !== index));
                        setCreatingSubIndex((cur) => {
                          if (cur === null) return null;
                          if (cur === index) {
                            setNewSubName('');
                            return null;
                          }
                          return cur > index ? cur - 1 : cur;
                        });
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  {creatingSubIndex === index && (
                    <div className="flex items-center gap-2 pl-1">
                      <div className="flex-1">
                        <FloatingInput
                          label={t('newCategoryName')}
                          value={newSubName}
                          maxLength={50}
                          autoFocus
                          onChange={(e) => setNewSubName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCreateInline(index);
                            }
                          }}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!newSubName.trim() || createCategoryMutation.isPending}
                        onClick={() => handleCreateInline(index)}
                      >
                        {createCategoryMutation.isPending ? t('saving') : t('save')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCreatingSubIndex(null);
                          setNewSubName('');
                        }}
                      >
                        {t('cancel')}
                      </Button>
                    </div>
                  )}
                  </div>
                ))}

                {fields.length > 0 && (
                  <SubcategorySummary
                    control={form.control as unknown as Control<{ subcategories: { category: string; value: number }[]; value: number; [key: string]: unknown }>}
                    formatCurrency={formatDisplayValue}
                  />
                )}

                {form.formState.errors.subcategories?.message && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.subcategories.message}
                  </p>
                )}
              </div>
            )}

            {isEditing && release?.aiReport && (
              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{t('aiReportSection')}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const el = savedReportRef.current;
                      if (!el) return;
                      el.style.opacity = '0.01';
                      el.style.height = 'auto';
                      el.style.width = 'auto';
                      el.style.position = 'fixed';
                      el.style.top = '0';
                      el.style.left = '0';
                      el.focus();
                      el.setSelectionRange(0, el.value.length);
                      const ok = document.execCommand('copy');
                      el.style.opacity = '0';
                      el.style.height = '1px';
                      el.style.width = '1px';
                      el.style.position = 'absolute';
                      if (ok) toast.success(t('aiReportCopied'));
                      else toast.error('Copy failed');
                    }}
                  >
                    <ClipboardCopy className="h-3 w-3 mr-1" />
                    {t('aiCopyReport')}
                  </Button>
                </div>
                <textarea
                  ref={savedReportRef}
                  value={release.aiReport}
                  readOnly
                  aria-hidden
                  tabIndex={-1}
                  className="absolute opacity-0 h-px w-px overflow-hidden pointer-events-none"
                />
                <div className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs text-muted-foreground">
                  {release.aiReport}
                </div>
              </div>
            )}

            <FormField
              control={form.control}
              name="observations"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div className="relative">
                      <FloatingTextarea
                        label={t('observations')}
                        maxLength={200}
                        {...field}
                      />
                      <div className="text-xs text-muted-foreground text-right mt-1">
                        {field.value?.length || 0}/200
                      </div>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <SheetFooter className="gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? t('saving') : t('save')}
              </Button>
            </SheetFooter>
          </form>
        </Form>
        )}
      </SheetContent>
    </Sheet>
  );
}
