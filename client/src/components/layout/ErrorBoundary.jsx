import { Component } from 'react';
import { Button, ErrorState } from '../ui';
import { Logo } from './Logo';

function isChunkLoadError(error) {
  const name = String(error?.name || '');
  const message = String(error?.message || '');
  return (
    name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Importing a module script failed/i.test(message)
  );
}

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '', isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const chunkError = isChunkLoadError(error);
    return {
      hasError: true,
      isChunkError: chunkError,
      errorMessage: chunkError
        ? 'SkillSync was updated since you opened this tab. Reload to load the latest version.'
        : error?.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
          <div className="w-full max-w-lg flex flex-col items-center gap-6">
            <Logo variant="stacked" size="md" />
            <ErrorState
              title={
                this.state.isChunkError
                  ? 'A new version is available'
                  : 'Something went wrong'
              }
              description={this.state.errorMessage}
              onRetry={() => window.location.reload()}
              retryLabel={this.state.isChunkError ? 'Reload' : 'Reload page'}
            />
            {!this.state.isChunkError && (
              <div className="mt-4 flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    window.location.href = '/';
                  }}
                >
                  Return home
                </Button>
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
