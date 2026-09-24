sed -i 's/              title="Refresh Data"//g' src/pages/AdminDashboard.tsx
sed -i 's/            >/>/g' src/pages/AdminDashboard.tsx
sed -i 's/              <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5" \/>//g' src/pages/AdminDashboard.tsx
sed -i '/<\/button>/,/<\/div>/d' src/pages/AdminDashboard.tsx
