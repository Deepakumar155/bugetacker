'use client';

import { useState, useRef, useMemo } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Popover from '@mui/material/Popover';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;
const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYMD(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function parseYMD(value?: string): { year: number; month: number; day: number } | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [yStr, mStr, dStr] = value.split('-');
  const year = Number(yStr);
  const month = Number(mStr) - 1;
  const day = Number(dStr);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatReadable(value?: string): string {
  const parsed = parseYMD(value);
  if (!parsed) return '';
  return `${pad2(parsed.day)} ${SHORT_MONTHS[parsed.month]} ${parsed.year}`;
}

export interface DatePickerFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
  placeholder?: string;
  size?: 'small' | 'medium';
  fullWidth?: boolean;
  disabled?: boolean;
}

export default function DatePickerField({
  label,
  value,
  onChange,
  minDate,
  placeholder = 'Select date',
  size = 'small',
  fullWidth = true,
  disabled = false,
}: DatePickerFieldProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const today = new Date();
  const todayYmd = formatYMD(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState<number>(today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(today.getMonth());

  const handleOpen = () => {
    if (disabled) return;
    const parsedVal = parseYMD(value);
    const parsedMin = parseYMD(minDate);
    if (parsedVal) {
      setViewYear(parsedVal.year);
      setViewMonth(parsedVal.month);
    } else if (parsedMin && minDate && minDate > todayYmd) {
      setViewYear(parsedMin.year);
      setViewMonth(parsedMin.month);
    } else {
      const now = new Date();
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
    }
    setAnchorEl(wrapperRef.current);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const ymd = formatYMD(viewYear, viewMonth, day);
    if (minDate && ymd < minDate) return;
    onChange(ymd);
    handleClose();
  };

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const open = Boolean(anchorEl);
  const displayValue = formatReadable(value);
  const isTodayDisabled = Boolean(minDate && todayYmd < minDate);

  return (
    <Box ref={wrapperRef} sx={{ width: fullWidth ? '100%' : 'auto' }}>
      <TextField
        label={label}
        value={displayValue}
        placeholder={placeholder}
        size={size}
        fullWidth={fullWidth}
        disabled={disabled}
        onClick={handleOpen}
        slotProps={{
          input: {
            readOnly: true,
            sx: { cursor: disabled ? 'default' : 'pointer' },
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  edge="end"
                  disabled={disabled}
                  aria-label={`Open calendar for ${label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpen();
                  }}
                >
                  <CalendarMonthOutlinedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </InputAdornment>
            ),
          },
          htmlInput: {
            sx: { cursor: disabled ? 'default' : 'pointer' },
          },
          inputLabel: {
            shrink: Boolean(displayValue) || open ? true : undefined,
          },
        }}
      />

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        sx={{ zIndex: 1400 }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.75,
              width: 292,
              p: 2,
              borderRadius: '12px',
              border: '1px solid',
              borderColor: 'divider',
            },
          },
        }}
      >
        {/* Month / Year Navigation */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <IconButton size="small" onClick={handlePrevMonth} aria-label="Previous month">
            <ChevronLeftIcon fontSize="small" />
          </IconButton>
          <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
            {MONTHS[viewMonth]} {viewYear}
          </Typography>
          <IconButton size="small" onClick={handleNextMonth} aria-label="Next month">
            <ChevronRightIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* Weekday Headers */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.25, mb: 0.5 }}>
          {WEEKDAYS.map((wd) => (
            <Typography
              key={wd}
              sx={{
                fontSize: 11,
                fontWeight: 700,
                color: 'text.secondary',
                textAlign: 'center',
                py: 0.5,
              }}
            >
              {wd}
            </Typography>
          ))}
        </Box>

        {/* Calendar Days */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.35 }}>
          {calendarCells.map((day, idx) => {
            if (day === null) {
              return <Box key={`blank-${idx}`} sx={{ height: 34 }} />;
            }
            const ymd = formatYMD(viewYear, viewMonth, day);
            const isSelected = ymd === value;
            const isToday = ymd === todayYmd;
            const isDisabled = Boolean(minDate && ymd < minDate);

            return (
              <ButtonBase
                key={ymd}
                disabled={isDisabled}
                aria-label={ymd}
                onClick={() => handleSelectDay(day)}
                sx={{
                  height: 34,
                  width: '100%',
                  borderRadius: '8px',
                  fontSize: 12.5,
                  fontWeight: isSelected || isToday ? 700 : 500,
                  color: isSelected
                    ? '#fff'
                    : isDisabled
                    ? 'text.disabled'
                    : isToday
                    ? 'primary.main'
                    : 'text.primary',
                  bgcolor: isSelected ? 'primary.main' : 'transparent',
                  border: !isSelected && isToday ? '1px solid' : '1px solid transparent',
                  borderColor: !isSelected && isToday ? 'primary.main' : 'transparent',
                  '&:hover': isDisabled
                    ? undefined
                    : {
                        bgcolor: isSelected ? 'primary.dark' : 'action.hover',
                      },
                }}
              >
                {day}
              </ButtonBase>
            );
          })}
        </Box>

        {/* Footer Actions */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1.5, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
          <Button
            size="small"
            disabled={isTodayDisabled}
            onClick={() => {
              onChange(todayYmd);
              handleClose();
            }}
            sx={{ fontSize: 12, fontWeight: 600, minWidth: 0, px: 1 }}
          >
            Today
          </Button>
          <Button
            size="small"
            color="inherit"
            onClick={() => {
              onChange('');
              handleClose();
            }}
            sx={{ fontSize: 12, color: 'text.secondary', minWidth: 0, px: 1 }}
          >
            Clear
          </Button>
        </Box>
      </Popover>
    </Box>
  );
}
