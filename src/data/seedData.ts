import type { AuthorStamp, Subject, UserProfile, VaultItem } from '../types';

const seedAuthorA: AuthorStamp = {
  userId: 'seed-ismail',
  name: 'Ismail',
  avatarType: 'icon',
  avatarValue: 'terminal',
  color: '#6366f1',
  timestamp: '2026-10-12T09:30:00.000Z',
};

const seedAuthorB: AuthorStamp = {
  userId: 'seed-aisha',
  name: 'Aisha',
  avatarType: 'icon',
  avatarValue: 'atom',
  color: '#10b981',
  timestamp: '2026-10-14T14:15:00.000Z',
};

export const SEED_MEMBERS: UserProfile[] = [
  {
    id: 'seed-ismail',
    name: 'Ismail',
    role: 'Lab & Code Lead',
    avatarType: 'icon',
    avatarValue: 'terminal',
    color: '#6366f1',
    joinedAt: '2026-10-12T09:30:00.000Z',
  },
  {
    id: 'seed-aisha',
    name: 'Aisha',
    role: 'Syllabus & Notes Lead',
    avatarType: 'icon',
    avatarValue: 'atom',
    color: '#10b981',
    joinedAt: '2026-10-14T14:15:00.000Z',
  },
];

export const SEED_SUBJECTS: Subject[] = [
  {
    id: 'sub-dsa',
    name: 'Data Structures & Algorithms',
    code: 'CS301',
    semester: 'Semester 3',
    credits: 4,
    color: '#6366f1',
    icon: 'binary',
    createdBy: seedAuthorA,
  },
  {
    id: 'sub-os',
    name: 'Operating Systems',
    code: 'CS302',
    semester: 'Semester 3',
    credits: 4,
    color: '#06b6d4',
    icon: 'cpu',
    createdBy: seedAuthorB,
  },
  {
    id: 'sub-dbms',
    name: 'Database Management Systems',
    code: 'CS303',
    semester: 'Semester 3',
    credits: 3,
    color: '#f59e0b',
    icon: 'database',
    createdBy: seedAuthorA,
  },
];

export const SEED_ITEMS: VaultItem[] = [
  {
    id: 'item-dsa-syl-1',
    type: 'syllabus',
    subjectId: 'sub-dsa',
    semester: 'Semester 3',
    unit: 'Unit 1: Trees & Graphs',
    title: 'AVL Trees, B-Trees & Graph Traversals',
    summary: 'Complete Unit 1 syllabus covering height-balanced trees, rotations, BFS, DFS, and Dijkstra shortest path.',
    markdown:
      '### Syllabus Topics\n- Binary Search Trees & AVL Rotations (LL, RR, LR, RL)\n- Red-Black Trees & B-Tree insertion/deletion\n- Graph Representations (Adjacency Matrix vs List)\n- BFS, DFS, Topological Sort\n- Minimum Spanning Tree (Prim & Kruskal) and Dijkstra\n\n### Reference Books\n- Cormen (CLRS) — *Introduction to Algorithms*\n- Seymour Lipschutz — *Data Structures*',
    codeBlocks: [],
    tags: ['Midterm', 'High-Weightage', 'Trees', 'Graphs'],
    isPinned: true,
    status: 'in-progress',
    createdBy: seedAuthorB,
    lastEditedBy: seedAuthorB,
    editHistory: [
      {
        ...seedAuthorB,
        action: 'created',
        summary: 'Added Unit 1 official syllabus & reference books',
      },
    ],
  },
  {
    id: 'item-dsa-lab-1',
    type: 'lab',
    subjectId: 'sub-dsa',
    semester: 'Semester 3',
    unit: 'Lab 4: Divide & Conquer',
    title: 'Merge Sort & Quick Sort Performance Lab',
    summary: 'C++ implementation and time-complexity comparison of Merge Sort O(n log n) and Quick Sort.',
    markdown:
      'Important lab for practical exams. Remember to explain why Merge Sort is stable while standard Quick Sort is in-place.',
    codeBlocks: [
      {
        id: 'cb-merge-1',
        filename: 'merge_sort.cpp',
        language: 'cpp',
        code: `#include <iostream>
#include <vector>
using namespace std;

void merge(vector<int>& arr, int l, int m, int r) {
    vector<int> left(arr.begin() + l, arr.begin() + m + 1);
    vector<int> right(arr.begin() + m + 1, arr.begin() + r + 1);
    size_t i = 0, j = 0;
    int k = l;
    while (i < left.size() && j < right.size()) {
        arr[k++] = (left[i] <= right[j]) ? left[i++] : right[j++];
    }
    while (i < left.size()) arr[k++] = left[i++];
    while (j < right.size()) arr[k++] = right[j++];
}

void mergeSort(vector<int>& arr, int l, int r) {
    if (l >= r) return;
    int m = l + (r - l) / 2;
    mergeSort(arr, l, m);
    mergeSort(arr, m + 1, r);
    merge(arr, l, m, r);
}`,
      },
    ],
    labFields: {
      aim: 'To implement Merge Sort using Divide & Conquer and analyze its O(n log n) time complexity.',
      apparatus: 'GCC / G++ Compiler, VS Code, C++17 Standard Library',
      algorithm:
        '1. Divide the array into two halves until subarray size is 1.\n2. Recursively sort both halves.\n3. Merge the two sorted halves using two pointers in O(n) time.',
      sampleOutput: 'Input: [38, 27, 43, 3, 9, 82, 10]\nSorted: [3, 9, 10, 27, 38, 43, 82]',
      vivaQuestions: [
        'Why is Merge Sort preferred for linked lists?',
        'What is the worst-case space complexity of Merge Sort?',
        'When does Quick Sort degrade to O(n^2)?',
      ],
    },
    tags: ['Lab-Exam', 'Sorting', 'C++', 'Viva'],
    isPinned: true,
    status: 'mastered',
    createdBy: seedAuthorA,
    lastEditedBy: seedAuthorA,
    editHistory: [
      {
        ...seedAuthorA,
        action: 'created',
        summary: 'Uploaded Merge Sort C++ lab code & viva questions',
      },
    ],
  },
  {
    id: 'item-os-note-1',
    type: 'note',
    subjectId: 'sub-os',
    semester: 'Semester 3',
    unit: 'Unit 3: Deadlocks',
    title: 'Deadlock Conditions & Banker’s Algorithm',
    summary: 'Concise exam notes on the 4 Coffman conditions and how Banker’s Algorithm checks safe states.',
    markdown:
      '### 4 Necessary Conditions (Coffman)\n1. **Mutual Exclusion** — At least one resource is non-shareable.\n2. **Hold and Wait** — Process holds a resource while waiting for another.\n3. **No Preemption** — Resources cannot be forcibly taken away.\n4. **Circular Wait** — Closed chain of processes waiting on each other.\n\n### Banker’s Algorithm Key Formula\n`Need[i][j] = Max[i][j] - Allocation[i][j]`\nA state is **safe** if there exists a sequence `<P1, P2, ..., Pn>` where every process can finish with `Work + Allocation`.',
    codeBlocks: [],
    tags: ['Exam-Important', 'Deadlocks', 'Unit-3'],
    isPinned: false,
    status: 'in-progress',
    createdBy: seedAuthorB,
    lastEditedBy: seedAuthorA,
    editHistory: [
      {
        ...seedAuthorB,
        action: 'created',
        summary: 'Created Deadlocks summary notes',
      },
      {
        ...seedAuthorA,
        action: 'edited',
        summary: 'Added Banker’s Algorithm Need formula',
      },
    ],
  },
  {
    id: 'item-dbms-code-1',
    type: 'code',
    subjectId: 'sub-dbms',
    semester: 'Semester 3',
    unit: 'Unit 2: SQL & Joins',
    title: 'SQL Joins, Group By & Window Functions Cheatsheet',
    summary: 'Ready-to-paste SQL queries for lab practicals: INNER/LEFT JOIN, HAVING, and RANK().',
    markdown: 'Use these queries for DBMS Lab 3 & 4 practical tests.',
    codeBlocks: [
      {
        id: 'cb-sql-1',
        filename: 'lab_queries.sql',
        language: 'sql',
        code: `-- Top 3 students per department using Window Function
SELECT dept_name, student_name, gpa,
       RANK() OVER (PARTITION BY dept_name ORDER BY gpa DESC) AS dept_rank
FROM students
JOIN departments ON students.dept_id = departments.id;

-- Departments with average GPA > 3.5
SELECT dept_id, AVG(gpa) AS avg_gpa
FROM students
GROUP BY dept_id
HAVING AVG(gpa) > 3.5;`,
      },
    ],
    tags: ['SQL', 'Lab-Cheatsheet', 'Joins'],
    isPinned: false,
    status: 'mastered',
    createdBy: seedAuthorA,
    lastEditedBy: seedAuthorA,
    editHistory: [
      {
        ...seedAuthorA,
        action: 'created',
        summary: 'Added SQL window function & HAVING cheatsheet',
      },
    ],
  },
];
