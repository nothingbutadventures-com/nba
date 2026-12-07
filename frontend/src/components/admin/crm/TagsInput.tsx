"use client";

import React from "react";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import Chip from "@mui/material/Chip";

interface Props {
  value: string[];
  onChange: (tags: string[]) => void;
  options?: string[];
  label?: string;
  size?: "small" | "medium";
  placeholder?: string;
}

export default function TagsInput({ value, onChange, options = [], label = "Tags", size = "small", placeholder = "Type and press Enter" }: Props) {
  return (
    <Autocomplete
      multiple
      freeSolo
      size={size}
      options={options}
      value={value}
      onChange={(_, v) => onChange(Array.from(new Set(v.map((t) => String(t).trim().toLowerCase()).filter(Boolean))))}
      renderValue={(vals, getItemProps) =>
        vals.map((t, i) => {
          const { key, ...rest } = getItemProps({ index: i });
          return <Chip key={key} size="small" label={t} {...rest} sx={{ bgcolor: "#f1f5f9", fontWeight: 500 }} />;
        })
      }
      renderInput={(params) => <TextField {...params} label={label} placeholder={value.length ? "" : placeholder} />}
    />
  );
}
