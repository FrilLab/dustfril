import { AppShell } from './features/app-shell/AppShell';
import { ThemeProvider } from './theme/ThemeProvider';
import './styles/style.css';

function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

export default App;
