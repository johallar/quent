// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { RunComparisonPage } from '@/pages/RunComparisonPage';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/compare-runs')({
  component: RunComparisonPage,
});
